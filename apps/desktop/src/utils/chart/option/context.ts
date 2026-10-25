import chroma from 'chroma-js'
import type { ChartDataset, ChartOptions, ChartSpec } from '../types'
import { formatNumber } from '../format'

export interface BuildSettings {
  /** Size the chart is drawn at, in px. */
  width: number
  height: number
  /** Multiplier for every px size in the options (text, lines, markers). */
  scale?: number
  /** Gallery thumbnails: drop all text. */
  minimal?: boolean
}

export interface Box {
  left: number
  top: number
  right: number
  bottom: number
}

export interface LegendEntry {
  name: string
  color: string
  shape?: 'square' | 'circle' | 'line'
}

/** Everything the per-kind builders share. */
export interface Ctx {
  spec: ChartSpec
  o: ChartOptions
  ds: ChartDataset
  width: number
  height: number
  k: number
  minimal: boolean
  family: string
  fontSize: number
  ink: string
  muted: string
  /** Colour of axis titles (the axis text colour when none is set). */
  axisTitleInk: string
  axisColor: string
  /** Surface color drawn around markers so they read on top of lines. */
  ring: string
  /** Space left for the plot after title and legend. */
  box: Box
  graphics: any[]
  px: (v: number) => number
  fmt: (v: number | null | undefined) => string
  font: (size?: number, weight?: string | number, style?: string) => string
  text: (size?: number, color?: string, weight?: string | number) => Record<string, any>
  measure: (text: string, size?: number, weight?: string | number, style?: string) => number
  ellipsize: (text: string, maxWidth: number, size?: number, weight?: string | number, style?: string) => string
}

let measureCtx: CanvasRenderingContext2D | null | undefined

const measureWith = (text: string, font: string, size: number): number => {
  if (measureCtx === undefined) {
    try {
      measureCtx = typeof document !== 'undefined' ? document.createElement('canvas').getContext('2d') : null
    } catch {
      measureCtx = null
    }
  }
  if (!measureCtx) return text.length * size * 0.56
  measureCtx.font = font
  return measureCtx.measureText(text).width
}

const darker = (color: string, amount: number) => {
  try {
    return chroma(color).darken(amount).hex()
  } catch {
    return color
  }
}

const alpha = (color: string, a: number) => {
  try {
    return chroma(color).alpha(a).css()
  } catch {
    return color
  }
}

export const createCtx = (spec: ChartSpec, ds: ChartDataset, settings: BuildSettings): Ctx => {
  const o = spec.options
  const k = settings.scale && settings.scale > 0 ? settings.scale : 1
  const px = (v: number) => Math.max(0, (Number(v) || 0) * k)
  const family = `"${o.fontFamily}", system-ui, -apple-system, "Segoe UI", sans-serif`
  const fontSize = Math.max(1, px(o.fontSize))
  const font = (size = fontSize, weight: string | number = 'normal', style = 'normal') => `${style} ${weight} ${size}px ${family}`
  const pad = px(o.padding)
  const ink = o.textColor || '#52514e'
  const ctx: Ctx = {
    spec,
    o,
    ds,
    width: settings.width,
    height: settings.height,
    k,
    minimal: !!settings.minimal,
    family,
    fontSize,
    ink,
    muted: alpha(ink, 0.8),
    axisTitleInk: o.axisTitleColor || ink,
    axisColor: darker(o.gridColor || '#e1e0d9', 0.7),
    ring: o.background && o.background !== 'transparent' ? o.background : '#ffffff',
    box: { left: pad, top: pad, right: pad, bottom: pad },
    graphics: [],
    px,
    fmt: (v) => (v === null || v === undefined || !Number.isFinite(v) ? '' : formatNumber(v, o.numberFormat)),
    font,
    text: (size = fontSize, color = alpha(ink, 0.8), weight: string | number = 'normal') => ({
      fontFamily: family,
      fontSize: size,
      fontWeight: weight,
      color,
    }),
    measure: (text, size = fontSize, weight: string | number = 'normal', style = 'normal') => measureWith(text, font(size, weight, style), size),
    ellipsize: (text, maxWidth, size = fontSize, weight: string | number = 'normal', style = 'normal') => {
      if (measureWith(text, font(size, weight, style), size) <= maxWidth) return text
      let lo = 0
      let hi = text.length
      while (lo < hi) {
        const mid = Math.ceil((lo + hi) / 2)
        if (measureWith(`${text.slice(0, mid)}…`, font(size, weight, style), size) <= maxWidth) lo = mid
        else hi = mid - 1
      }
      return lo > 0 ? `${text.slice(0, lo)}…` : ''
    },
  }
  return ctx
}

export interface TextOpts {
  size?: number
  weight?: string | number
  color?: string
  align?: 'left' | 'center' | 'right'
  baseline?: 'top' | 'middle' | 'bottom'
  maxWidth?: number
  italic?: boolean
  underline?: boolean
}

export const textGraphic = (c: Ctx, x: number, y: number, text: string, opts: TextOpts = {}) => {
  const size = opts.size ?? c.fontSize
  const align = opts.align ?? 'left'
  const verticalAlign = opts.baseline ?? 'middle'
  const weight = opts.weight ?? 'normal'
  const fontStyle = opts.italic ? 'italic' : 'normal'
  return {
    type: 'text',
    silent: true,
    z: 100,
    x,
    y,
    style: {
      text: opts.maxWidth ? c.ellipsize(text, opts.maxWidth, size, weight, fontStyle) : text,
      fill: opts.color ?? c.ink,
      font: c.font(size, weight, fontStyle),
      fontSize: size,
      fontFamily: c.family,
      fontWeight: weight,
      fontStyle,
      align,
      textAlign: align,
      verticalAlign,
      textVerticalAlign: verticalAlign,
    },
  }
}

export const addText = (c: Ctx, x: number, y: number, text: string, opts: TextOpts = {}) => {
  const graphic = textGraphic(c, x, y, text, opts)
  c.graphics.push(graphic)
  if (!opts.underline) return
  // The renderer has no text decoration, so the underline is drawn as a line.
  const shown = graphic.style.text
  if (!shown) return
  const size = opts.size ?? c.fontSize
  const width = c.measure(shown, size, opts.weight ?? 'normal', opts.italic ? 'italic' : 'normal')
  const align = opts.align ?? 'left'
  const left = align === 'center' ? x - width / 2 : align === 'right' ? x - width : x
  const baseline = opts.baseline ?? 'middle'
  const top = baseline === 'top' ? y : baseline === 'bottom' ? y - size * 1.2 : y - size * 0.6
  const stroke = opts.color ?? c.ink
  const lineWidth = Math.max(1, size * 0.06)
  const line = (ly: number) => ({
    type: 'line',
    silent: true,
    z: 100,
    shape: { x1: left, y1: ly, x2: left + width, y2: ly },
    style: { stroke, lineWidth },
  })
  if (opts.underline) c.graphics.push(line(top + size * 1.08))
}

/** Title and subtitle at the top; shrinks the plot box. */
export const layoutTitle = (c: Ctx) => {
  const { o } = c
  if (c.minimal || (!o.title && !o.subtitle)) return
  const titleSize = c.px(o.titleSize)
  const avail = c.width - c.box.left - c.box.right
  const x = o.titleAlign === 'center' ? c.width / 2 : o.titleAlign === 'right' ? c.width - c.box.right : c.box.left
  let y = c.box.top
  if (o.title) {
    addText(c, x, y, o.title, {
      size: titleSize,
      weight: o.titleBold ? 600 : 'normal',
      color: o.titleColor || o.textColor,
      italic: o.titleItalic,
      underline: o.titleUnderline,
      align: o.titleAlign,
      baseline: 'top',
      maxWidth: avail,
    })
    y += titleSize * 1.25
  }
  if (o.subtitle) {
    addText(c, x, y, o.subtitle, { size: c.fontSize, color: c.muted, align: o.titleAlign, baseline: 'top', maxWidth: avail })
    y += c.fontSize * 1.4
  }
  c.box.top = y + c.fontSize * 0.7
}

/** Legend text and dot settings, resolved to px for this chart. */
const legendStyle = (c: Ctx) => {
  const { o } = c
  const size = o.legendFontSize > 0 ? c.px(o.legendFontSize) : c.fontSize
  return {
    size,
    weight: (o.legendBold ? 600 : 'normal') as string | number,
    style: o.legendItalic ? 'italic' : 'normal',
    italic: o.legendItalic,
    underline: o.legendUnderline,
    // Dot size: set by hand, or relative to the text.
    dot: o.legendMarkerSize > 0 ? c.px(o.legendMarkerSize) : size * 0.8,
  }
}

/**
 * Legend drawn as graphics so it wraps and aligns predictably, for any chart
 * kind (ECharts' own legend can only list some series types' items).
 */
export const layoutLegend = (c: Ctx, entries: LegendEntry[] | null) => {
  const { o } = c
  if (c.minimal || !o.showLegend || !entries?.length) return
  const { size, weight, style, italic, underline, dot: sw } = legendStyle(c)
  const textColor = o.legendColor || c.ink
  const gapIn = size * 0.45
  const gapItem = size * 1.15
  // A big dot needs a taller row than the text does.
  const lineH = Math.max(size * 1.55, sw * 1.3)
  const edge = o.legendPosition
  const horizontal = edge === 'top' || edge === 'bottom'
  const maxText = horizontal ? (c.width - c.box.left - c.box.right) * 0.9 : c.width * 0.3
  const items = entries.map((e) => {
    const name = c.ellipsize(e.name, Math.max(size * 2, maxText - sw - gapIn), size, weight, style)
    return { ...e, name, w: sw + gapIn + c.measure(name, size, weight, style) }
  })

  const text = (item: (typeof items)[number], x: number, y: number) =>
    addText(c, x + sw + gapIn, y, item.name, { size, color: textColor, weight, italic, underline })

  const swatch = (item: (typeof items)[number], x: number, y: number) => {
    // 'auto' follows the chart type: lines get a short line, pies a circle, bars a rounded square.
    const kind = o.legendMarker !== 'auto' ? o.legendMarker : item.shape === 'line' ? 'line' : item.shape === 'circle' ? 'circle' : 'rounded'
    if (kind === 'line') {
      c.graphics.push({
        type: 'line', silent: true, z: 100,
        shape: { x1: x, y1: y, x2: x + sw, y2: y },
        style: { stroke: item.color, lineWidth: Math.max(1.5, size * 0.16), lineCap: 'round' },
      })
      return
    }
    c.graphics.push({
      type: kind === 'circle' ? 'circle' : 'rect',
      silent: true,
      z: 100,
      shape: kind === 'circle'
        ? { cx: x + sw / 2, cy: y, r: sw / 2 }
        : { x, y: y - sw / 2, width: sw, height: sw, r: kind === 'rounded' ? sw * 0.22 : 0 },
      style: { fill: item.color },
    })
  }

  if (horizontal) {
    const maxW = c.width - c.box.left - c.box.right
    const rows: (typeof items)[] = [[]]
    let rowW = 0
    for (const item of items) {
      const add = (rows[rows.length - 1].length ? gapItem : 0) + item.w
      if (rows[rows.length - 1].length && rowW + add > maxW) {
        rows.push([item])
        rowW = item.w
      } else {
        rows[rows.length - 1].push(item)
        rowW += add
      }
    }
    const legendH = rows.length * lineH
    let y = edge === 'top' ? c.box.top + lineH / 2 : c.height - c.box.bottom - legendH + lineH / 2
    for (const row of rows) {
      const w = row.reduce((sum, it) => sum + it.w, 0) + gapItem * (row.length - 1)
      let x = c.box.left + (maxW - w) / 2
      for (const item of row) {
        swatch(item, x, y)
        text(item, x, y)
        x += item.w + gapItem
      }
      y += lineH
    }
    if (edge === 'top') c.box.top += legendH + size * 0.6
    else c.box.bottom += legendH + size * 0.6
    return
  }

  const colW = Math.max(...items.map((it) => it.w))
  const availH = c.height - c.box.top - c.box.bottom
  const totalH = items.length * lineH
  let y = c.box.top + Math.max(0, (availH - totalH) / 2) + lineH / 2
  const x = edge === 'left' ? c.box.left : c.width - c.box.right - colW
  for (const item of items) {
    swatch(item, x, y)
    text(item, x, y)
    y += lineH
  }
  if (edge === 'left') c.box.left += colW + size * 1.2
  else c.box.right += colW + size * 1.2
}

/** Color ramp legend (heatmaps). */
export const layoutGradientLegend = (c: Ctx, min: number, max: number, colors: string[]) => {
  const { o } = c
  if (c.minimal || !o.showLegend) return
  const { size, weight, italic, underline } = legendStyle(c)
  const textColor = o.legendColor || c.muted
  const barH = size * 0.6
  const barW = Math.min(c.width * 0.5, size * 16)
  const minText = c.fmt(min)
  const maxText = c.fmt(max)
  const block = barH + size * 1.4
  const edge = o.legendPosition
  const top = edge === 'bottom' ? c.height - c.box.bottom - block : c.box.top
  const x = (c.width - barW) / 2
  c.graphics.push({
    type: 'rect', silent: true, z: 100,
    shape: { x, y: top, width: barW, height: barH, r: barH / 2 },
    style: {
      fill: {
        type: 'linear', x: 0, y: 0, x2: 1, y2: 0,
        colorStops: colors.map((color, i) => ({ offset: i / Math.max(1, colors.length - 1), color })),
      },
    },
  })
  const label = { size: size * 0.9, color: textColor, weight, italic, underline }
  addText(c, x, top + barH + size * 0.75, minText, { ...label, align: 'left' })
  addText(c, x + barW, top + barH + size * 0.75, maxText, { ...label, align: 'right' })
  if (edge === 'bottom') c.box.bottom += block + size * 0.6
  else c.box.top += block + size * 0.6
}

/** Center and radius for circular charts inside the plot box. */
export const plotCircle = (c: Ctx, fill = 0.92) => {
  const w = Math.max(1, c.width - c.box.left - c.box.right)
  const h = Math.max(1, c.height - c.box.top - c.box.bottom)
  return {
    cx: c.box.left + w / 2,
    cy: c.box.top + h / 2,
    r: (Math.min(w, h) / 2) * fill,
    w,
    h,
  }
}

/**
 * Fit a circular sector (start / sweep in degrees clockwise from 12 o'clock)
 * into the plot box: returns the center and radius that fill it best.
 */
export const fitSector = (c: Ctx, startDeg: number, sweepDeg: number, fill = 0.92, margin: number | { x: number; y: number } = 0) => {
  const mx = typeof margin === 'number' ? margin : margin.x
  const my = typeof margin === 'number' ? margin : margin.y
  return fitSectorInRect(
    {
      x: c.box.left + mx,
      y: c.box.top + my,
      w: c.width - c.box.left - c.box.right - mx * 2,
      h: c.height - c.box.top - c.box.bottom - my * 2,
    },
    startDeg,
    sweepDeg,
    fill,
  )
}

export interface Rect {
  x: number
  y: number
  w: number
  h: number
}

export const fitSectorInRect = (rect: Rect, startDeg: number, sweepDeg: number, fill = 0.92) => {
  const w = Math.max(1, rect.w)
  const h = Math.max(1, rect.h)
  const sweep = Math.max(1, Math.min(360, sweepDeg))
  const pts: [number, number][] = [[0, 0]]
  const steps = 72
  for (let i = 0; i <= steps; i++) {
    const a = ((startDeg + (sweep * i) / steps) * Math.PI) / 180
    pts.push([Math.sin(a), -Math.cos(a)])
  }
  const minX = Math.min(...pts.map((p) => p[0]))
  const maxX = Math.max(...pts.map((p) => p[0]))
  const minY = Math.min(...pts.map((p) => p[1]))
  const maxY = Math.max(...pts.map((p) => p[1]))
  const r = Math.max(1, Math.min(w / (maxX - minX), h / (maxY - minY)) * fill)
  const cx = rect.x + w / 2 - ((minX + maxX) / 2) * r
  const cy = rect.y + h / 2 - ((minY + maxY) / 2) * r
  return { cx, cy, r }
}

/** Split the plot box into a grid of equal cells (one gauge / ring each). */
export const plotCells = (c: Ctx, count: number): Rect[] => {
  const w = Math.max(1, c.width - c.box.left - c.box.right)
  const h = Math.max(1, c.height - c.box.top - c.box.bottom)
  // Pick the column count whose cells are closest to square.
  let best = 1
  let bestScore = Infinity
  for (let cols = 1; cols <= count; cols++) {
    const rows = Math.ceil(count / cols)
    const score = Math.abs(Math.log((w / cols) / (h / rows)))
    if (score < bestScore) {
      best = cols
      bestScore = score
    }
  }
  const cols = best
  const rows = Math.ceil(count / cols)
  const cw = w / cols
  const ch = h / rows
  return Array.from({ length: count }, (_, i) => {
    const row = Math.floor(i / cols)
    const inRow = row === rows - 1 ? count - row * cols : cols
    const offset = ((cols - inRow) * cw) / 2
    return { x: c.box.left + offset + (i % cols) * cw, y: c.box.top + row * ch, w: cw, h: ch }
  })
}

/** ECharts angles are degrees counter-clockwise from 3 o'clock. */
export const toEchartsAngle = (deg: number) => 90 - deg

export const gridFromBox = (c: Ctx) => ({
  left: c.box.left,
  right: c.box.right,
  top: c.box.top,
  bottom: c.box.bottom,
  outerBoundsMode: 'same',
  outerBoundsContain: 'all',
})
