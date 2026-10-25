import * as echarts from 'echarts/core'
import {
  BarChart,
  BoxplotChart,
  CandlestickChart,
  ChordChart,
  CustomChart,
  FunnelChart,
  GaugeChart,
  HeatmapChart,
  LineChart,
  ParallelChart,
  PictorialBarChart,
  PieChart,
  RadarChart,
  SankeyChart,
  ScatterChart,
  SunburstChart,
  TreemapChart,
} from 'echarts/charts'
import {
  GraphicComponent,
  GridComponent,
  ParallelComponent,
  PolarComponent,
  RadarComponent,
  VisualMapContinuousComponent,
} from 'echarts/components'
import { LabelLayout } from 'echarts/features'
import { CanvasRenderer, SVGRenderer } from 'echarts/renderers'
import type { ChartSpec } from './types'
import { buildChartOption } from './option'

echarts.use([
  BarChart,
  BoxplotChart,
  CandlestickChart,
  ChordChart,
  CustomChart,
  FunnelChart,
  GaugeChart,
  HeatmapChart,
  LineChart,
  ParallelChart,
  PictorialBarChart,
  PieChart,
  RadarChart,
  SankeyChart,
  ScatterChart,
  SunburstChart,
  TreemapChart,
  GraphicComponent,
  GridComponent,
  ParallelComponent,
  PolarComponent,
  RadarComponent,
  VisualMapContinuousComponent,
  LabelLayout,
  CanvasRenderer,
  SVGRenderer,
])

export interface RenderRequest {
  /** Size the chart is laid out at, in px. */
  width: number
  height: number
  /** Multiplier for every px size in the options (text, lines, markers). */
  scale?: number
  /** Device pixels per chart px. */
  pixelRatio?: number
  /** Gallery thumbnails: no text. */
  minimal?: boolean
}

/** Keep a single chart bitmap under this many pixels (~48 MB). */
const MAX_PIXELS = 12_000_000

let shared: { chart: echarts.ECharts; width: number; height: number } | null = null

/**
 * One offscreen ECharts instance renders every chart in turn: rendering is
 * synchronous, and each caller keeps the bitmap it gets back.
 */
const sharedChart = (width: number, height: number) => {
  if (!shared) {
    const dom = document.createElement('div')
    dom.style.width = `${width}px`
    dom.style.height = `${height}px`
    const chart = echarts.init(dom, null, { renderer: 'canvas', width, height, devicePixelRatio: 1 })
    shared = { chart, width, height }
  } else if (shared.width !== width || shared.height !== height) {
    shared.chart.resize({ width, height })
    shared.width = width
    shared.height = height
  }
  return shared.chart
}

const clampRatio = (width: number, height: number, ratio: number) =>
  Math.max(0.1, Math.min(ratio, Math.sqrt(MAX_PIXELS / Math.max(1, width * height))))

/** Draw a chart to a new canvas of `width × pixelRatio` device pixels. */
export const renderChartCanvas = (spec: ChartSpec, req: RenderRequest): HTMLCanvasElement | null => {
  const width = Math.max(1, Math.round(req.width))
  const height = Math.max(1, Math.round(req.height))
  const option = buildChartOption(spec, { width, height, scale: req.scale, minimal: req.minimal })
  try {
    const chart = sharedChart(width, height)
    chart.setOption(option, { notMerge: true, lazyUpdate: false, silent: true })
    return chart.renderToCanvas({ pixelRatio: clampRatio(width, height, req.pixelRatio ?? 1), backgroundColor: 'transparent' })
  } catch (err) {
    console.warn('Chart render failed:', err)
    // Start from a clean instance next time.
    shared?.chart.dispose()
    shared = null
    return null
  }
}

/** Vector SVG markup of a chart (for SVG export). */
export const renderChartSVG = (spec: ChartSpec, req: RenderRequest): string => {
  const width = Math.max(1, Math.round(req.width))
  const height = Math.max(1, Math.round(req.height))
  const chart = echarts.init(null as unknown as HTMLElement, null, { renderer: 'svg', ssr: true, width, height })
  try {
    chart.setOption(buildChartOption(spec, { width, height, scale: req.scale, minimal: req.minimal }))
    return chart.renderToSVGString()
  } catch (err) {
    console.warn('Chart SVG render failed:', err)
    return ''
  } finally {
    chart.dispose()
  }
}

/** Rounded background behind the chart (charts are transparent by default). */
export const paintBackground = (ctx: CanvasRenderingContext2D, spec: ChartSpec, x: number, y: number, width: number, height: number, scale = 1) => {
  const fill = spec.options.background
  if (!fill || fill === 'transparent') return
  const r = Math.max(0, Math.min(spec.options.backgroundRadius * scale, width / 2, height / 2))
  ctx.save()
  ctx.fillStyle = fill
  ctx.beginPath()
  if (r > 0 && typeof ctx.roundRect === 'function') ctx.roundRect(x, y, width, height, r)
  else ctx.rect(x, y, width, height)
  ctx.fill()
  ctx.restore()
}

/** Device-pixel steps the cache renders at, so zooming doesn't re-render every frame. */
const RATIO_STEPS = [0.25, 0.5, 0.75, 1, 1.5, 2, 3, 4, 6, 8]
const stepUp = (ratio: number) => RATIO_STEPS.find((s) => s >= ratio * 0.97) ?? RATIO_STEPS[RATIO_STEPS.length - 1]

export const fontReady = (family: string) => {
  try {
    return typeof document === 'undefined' || !document.fonts || document.fonts.check(`16px "${family}"`)
  } catch {
    return true
  }
}

/**
 * A chart's last bitmap. Content changes render at once; a zoom that needs
 * more pixels draws the old bitmap and re-renders sharper a moment later.
 */
export class ChartRaster {
  private bitmap: HTMLCanvasElement | null = null
  private key = ''
  private ratio = 0
  private pending: ReturnType<typeof setTimeout> | null = null
  private lastRender = 0

  constructor(private readonly onRefresh: () => void) {}

  invalidate() {
    this.key = ''
  }

  dispose() {
    if (this.pending) clearTimeout(this.pending)
    this.pending = null
    this.bitmap = null
  }

  /**
   * Draw the chart at (x, y) sized width × height in the current context
   * space; `deviceScale` is device pixels per unit of that space.
   */
  draw(ctx: CanvasRenderingContext2D, spec: ChartSpec, version: number, x: number, y: number, width: number, height: number, scale: number, deviceScale: number) {
    const key = `${version}|${Math.round(width)}|${Math.round(height)}|${scale.toFixed(4)}|${fontReady(spec.options.fontFamily) ? 1 : 0}`
    const wanted = stepUp(Math.max(0.05, deviceScale))
    const now = typeof performance !== 'undefined' ? performance.now() : Date.now()

    const stale = !!this.bitmap
    const contentChanged = key !== this.key
    const needsSharper = !contentChanged && wanted > this.ratio + 1e-6

    // While a resize drag changes the key every frame, keep frames cheap.
    const throttled = contentChanged && stale && now - this.lastRender < 40
    if ((contentChanged && !throttled) || !this.bitmap) {
      this.render(spec, key, width, height, scale, wanted)
    } else if (needsSharper || throttled) {
      this.schedule(spec, key, width, height, scale, wanted)
    }
    if (this.bitmap) ctx.drawImage(this.bitmap, x, y, width, height)
  }

  private render(spec: ChartSpec, key: string, width: number, height: number, scale: number, ratio: number) {
    if (this.pending) {
      clearTimeout(this.pending)
      this.pending = null
    }
    const bitmap = renderChartCanvas(spec, { width, height, scale, pixelRatio: ratio })
    this.lastRender = typeof performance !== 'undefined' ? performance.now() : Date.now()
    if (!bitmap) return
    this.bitmap = bitmap
    this.key = key
    this.ratio = ratio
  }

  private schedule(spec: ChartSpec, key: string, width: number, height: number, scale: number, ratio: number) {
    if (this.pending) clearTimeout(this.pending)
    this.pending = setTimeout(() => {
      this.pending = null
      this.render(spec, key, width, height, scale, ratio)
      this.onRefresh()
    }, 120)
  }
}
