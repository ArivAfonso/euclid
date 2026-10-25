import { FabricObject, classRegistry, util, type TSVGReviver } from 'fabric'
import type { ChartSpec } from '@/utils/chart/types'
import { cloneSpec, normalizeSpec, scaleOptions } from '@/utils/chart/spec'
import { ChartRaster, fontReady, paintBackground, renderChartSVG } from '@/utils/chart/engine'

/** Fired on window when a chart is double-clicked, so the editor can open it. */
export const CHART_EDIT_EVENT = 'euclid:chart-edit'

const EPSILON = 1e-3

/**
 * A data chart on the canvas. The chart spec (cells, data selection, styling)
 * lives on the object and serializes with it; ECharts draws it into a bitmap
 * at the zoom it is shown at, so it stays sharp.
 */
export class Chart extends FabricObject {
  static type = 'Chart'

  declare chart: ChartSpec
  /** Bumped on every spec change; part of the bitmap cache key. */
  declare _chartVersion: number
  declare _raster: ChartRaster
  declare _fontRequested: string | null

  constructor(options: Record<string, any> = {}) {
    const { chart, ...rest } = options
    super({ width: 600, height: 400, ...rest })
    this.chart = normalizeSpec(chart)
    this._chartVersion = 0
    this._fontRequested = null
    this.set({ strokeWidth: 0, stroke: null, fill: '', objectCaching: false, lockScalingFlip: true })
    this._raster = new ChartRaster(() => {
      this.dirty = true
      this.canvas?.requestRenderAll()
    })
    this.on('removed', () => this._raster.dispose())
    this.on('mousedblclick', () => {
      if (typeof window !== 'undefined') window.dispatchEvent(new CustomEvent(CHART_EDIT_EVENT, { detail: { id: (this as any).id } }))
    })
  }

  /** Replace the spec (data, selection and styling) and redraw. */
  setChart(spec: ChartSpec) {
    this.chart = normalizeSpec(cloneSpec(spec))
    this._chartVersion++
    this.dirty = true
    this.fire('chart:changed' as any, { target: this } as any)
  }

  /** Scale the chart from a corner: text, lines and markers grow with it. */
  get textScale(): number {
    const { x, y } = this.getObjectScaling()
    return Math.abs(x - 1) > EPSILON && Math.abs(y - 1) > EPSILON ? Math.min(x, y) : 1
  }

  /**
   * Turn transformer scaling into real width/height (and, for corner drags,
   * bigger text) so the chart keeps scale 1 and reads its true size.
   */
  bakeScale(): boolean {
    if (this.group) return false
    const sx = this.scaleX
    const sy = this.scaleY
    if (Math.abs(sx - 1) < EPSILON && Math.abs(sy - 1) < EPSILON) return false
    const textScale = Math.abs(sx - 1) > EPSILON && Math.abs(sy - 1) > EPSILON ? Math.min(sx, sy) : 1
    const center = this.getRelativeCenterPoint()
    this.set({ width: this.width * sx, height: this.height * sy, scaleX: 1, scaleY: 1 })
    if (textScale !== 1) {
      this.chart = { ...this.chart, options: scaleOptions(this.chart.options, textScale) }
      this._chartVersion++
    }
    this.setPositionByOrigin(center, 'center', 'center')
    this.setCoords()
    this.dirty = true
    this.fire('chart:changed' as any, { target: this } as any)
    return true
  }

  private requestFont() {
    const family = this.chart.options.fontFamily
    if (fontReady(family) || this._fontRequested === family || typeof document === 'undefined' || !document.fonts) return
    this._fontRequested = family
    document.fonts.load(`16px "${family}"`).then(() => {
      this.dirty = true
      this.canvas?.requestRenderAll()
    }, () => undefined)
  }

  override _render(ctx: CanvasRenderingContext2D) {
    const { x: sx, y: sy } = this.getObjectScaling()
    const scaleX = sx || 1
    const scaleY = sy || 1
    // Lay the chart out at its on-screen size so text isn't stretched.
    const w = this.width * scaleX
    const h = this.height * scaleY
    const textScale = this.textScale
    this.requestFont()
    ctx.save()
    ctx.scale(1 / scaleX, 1 / scaleY)
    paintBackground(ctx, this.chart, -w / 2, -h / 2, w, h, textScale)
    let deviceScale = 1
    if (typeof ctx.getTransform === 'function') {
      const m = ctx.getTransform()
      deviceScale = Math.sqrt(Math.abs(m.a * m.d - m.b * m.c)) || 1
    }
    this._raster.draw(ctx, this.chart, this._chartVersion, -w / 2, -h / 2, w, h, textScale, deviceScale)
    ctx.restore()
  }

  override toObject(propertiesToInclude: any[] = []): any {
    return {
      ...(super.toObject as any)(propertiesToInclude),
      chart: cloneSpec(this.chart),
    }
  }

  /** Vector SVG: ECharts' SVG renderer, placed with the object's transform. */
  override toSVG(reviver?: TSVGReviver): string {
    const w = this.width
    const h = this.height
    const svg = renderChartSVG(this.chart, { width: w, height: h })
      .replace(/^<svg\b/, `<svg x="${util.toFixed(-w / 2, 2)}" y="${util.toFixed(-h / 2, 2)}"`)
    const { background, backgroundRadius } = this.chart.options
    const bg = background && background !== 'transparent'
      ? `<rect x="${util.toFixed(-w / 2, 2)}" y="${util.toFixed(-h / 2, 2)}" width="${util.toFixed(w, 2)}" height="${util.toFixed(h, 2)}" rx="${backgroundRadius}" fill="${background}"></rect>\n`
      : ''
    const markup = [
      `<g transform="${util.matrixToSVG(this.calcOwnMatrix())}"${this.opacity !== 1 ? ` opacity="${this.opacity}"` : ''}>\n`,
      bg,
      svg,
      '\n</g>\n',
    ].join('')
    return reviver ? reviver(markup) : markup
  }
}

classRegistry.setClass(Chart, Chart.type)
