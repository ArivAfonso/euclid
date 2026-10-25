import type { MathItem, MathLayout, MathLayoutResult, MathPathItem, MathStyle } from './types'
import { prepareLatex } from './latex'

/**
 * Formula layout.
 *
 * KaTeX lays a formula out as HTML once; we read where every glyph, rule and SVG
 * path landed and keep that as a display list in em units. Painting it is a few
 * canvas calls, so size, color and every other style change is instant and stays
 * sharp at any zoom — nothing is rasterised, encoded or stored as an image.
 */

type Katex = typeof import('katex')

/** Base font size the formulas are measured at (px). Results are divided by it. */
const MEASURE_PX = 100
/** Text color of the measuring box: anything that keeps it follows the formula's color. */
const BASE_COLOR = 'rgb(1, 2, 3)'
const MARKER_CSS = 'display:inline-block;width:0;height:0;margin:0;padding:0;border:0;vertical-align:baseline;position:static'
/** Text worth drawing (KaTeX pads with spaces, no-break spaces and zero-width spaces). */
const VISIBLE = /[^\s​ ]/
const CACHE_LIMIT = 400

export const EMPTY_LAYOUT: MathLayout = Object.freeze({ width: 0, height: 0, items: [] }) as MathLayout

// ─── Engine: KaTeX and its fonts, loaded once ───

let katex: Katex | null = null
let fontsLoaded = false
let loading: Promise<void> | null = null

export const mathEngineReady = () => !!katex && fontsLoaded

/** Load KaTeX and its fonts. Layouts are exact (and cached) from then on. */
export const ensureMathEngine = (): Promise<void> => {
  if (mathEngineReady()) return Promise.resolve()
  if (!loading) {
    loading = (async () => {
      katex = await import('katex')
      if (typeof document !== 'undefined' && document.fonts) {
        // The faces come from katex.css (imported in main.ts); fetch them all up front
        // so a layout never measures with a fallback font.
        const faces: FontFace[] = []
        document.fonts.forEach((face) => {
          if (face.family.replace(/["']/g, '').startsWith('KaTeX_')) faces.push(face)
        })
        await Promise.allSettled(faces.map((face) => face.load()))
      }
      fontsLoaded = true
    })().catch((err) => {
      loading = null
      throw err
    })
  }
  return loading
}

// ─── Layout cache ───

const cache = new Map<string, MathLayoutResult>()

const remember = (key: string, value: MathLayoutResult) => {
  cache.set(key, value)
  if (cache.size > CACHE_LIMIT) cache.delete(cache.keys().next().value as string)
  return value
}

type LayoutOptions = Pick<MathStyle, 'display' | 'align' | 'lineSpacing'>

/**
 * Lay a formula out. Synchronous once `ensureMathEngine()` has resolved; before
 * that it returns an empty layout (callers re-layout when the engine is ready).
 */
export const layoutMath = (expression: string, options: LayoutOptions): MathLayoutResult => {
  if (!expression.trim() || !mathEngineReady() || typeof document === 'undefined' || !document.body) {
    return { layout: EMPTY_LAYOUT, error: null }
  }
  const latex = prepareLatex(expression, options.align)
  const stretch = Math.round(options.lineSpacing * 100) / 100
  const key = `${options.display ? 'D' : 'T'}|${stretch}|${latex}`
  const hit = cache.get(key)
  if (hit) {
    // Refresh its place in the LRU order.
    cache.delete(key)
    return remember(key, hit)
  }
  const render = (throwOnError: boolean) => katex!.renderToString(latex, {
    displayMode: options.display,
    output: 'html',
    throwOnError,
    strict: 'ignore',
    trust: false,
    macros: { '\\arraystretch': String(stretch) },
  })
  let html = ''
  let error: string | null = null
  try {
    html = render(true)
  } catch (err: any) {
    error = String(err?.rawMessage ?? err?.message ?? err)
    try {
      // Show the source in red instead of nothing.
      html = render(false)
    } catch {
      html = ''
    }
  }
  const result = { layout: html ? measure(html) : EMPTY_LAYOUT, error }
  // A face that failed to load would leave a fallback-font layout; don't keep that.
  return fontsSettled() ? remember(key, result) : result
}

const fontsSettled = () => !document.fonts?.check || document.fonts.check(`${MEASURE_PX}px KaTeX_Main`)

const htmlCache = new Map<string, string>()

/** KaTeX HTML for small UI previews (symbol buttons); '' until the engine has loaded. */
export const renderMathHtml = (latex: string): string => {
  if (!katex) return ''
  const hit = htmlCache.get(latex)
  if (hit !== undefined) return hit
  let html = ''
  try {
    html = katex.renderToString(latex, { output: 'html', throwOnError: false, strict: 'ignore' })
  } catch {
    // Leave the button empty rather than break the palette.
  }
  htmlCache.set(latex, html)
  return html
}

// ─── Measuring ───

let host: HTMLDivElement | null = null
let measureCtx: CanvasRenderingContext2D | null = null

const getHost = () => {
  if (host?.isConnected) return host
  host = document.createElement('div')
  host.setAttribute('aria-hidden', 'true')
  host.style.cssText = [
    'position:fixed', 'left:-100000px', 'top:0', 'opacity:0', 'pointer-events:none', 'z-index:-1',
    `font-size:${MEASURE_PX}px`, `color:${BASE_COLOR}`, 'line-height:normal', 'white-space:nowrap',
    'letter-spacing:normal', 'word-spacing:normal', 'text-transform:none', 'direction:ltr', 'contain:layout style',
  ].join(';')
  document.body.appendChild(host)
  return host
}

const getMeasureCtx = () => {
  if (!measureCtx) measureCtx = document.createElement('canvas').getContext('2d')
  return measureCtx
}

class Bounds {
  x0 = Infinity
  y0 = Infinity
  x1 = -Infinity
  y1 = -Infinity
  add(x0: number, y0: number, x1: number, y1: number) {
    if (!(x1 >= x0 && y1 >= y0)) return
    this.x0 = Math.min(this.x0, x0)
    this.y0 = Math.min(this.y0, y0)
    this.x1 = Math.max(this.x1, x1)
    this.y1 = Math.max(this.y1, y1)
  }
  addRect(r: { left: number; top: number; right: number; bottom: number }) {
    this.add(r.left, r.top, r.right, r.bottom)
  }
  get empty() {
    return this.x1 < this.x0
  }
}

const isTransparent = (color: string) =>
  !color || color === 'transparent' || color === 'none' || /^rgba\(.*,\s*0(\.0+)?\)$/.test(color)

/** null when the color is the formula's own (it can then be recolored without a re-layout). */
const colorOf = (color: string) => (color === BASE_COLOR ? null : color)

const SIDES = [
  { side: 'Top', horizontal: true, far: false },
  { side: 'Bottom', horizontal: true, far: true },
  { side: 'Left', horizontal: false, far: false },
  { side: 'Right', horizontal: false, far: true },
] as const

/**
 * Border width as KaTeX wrote it (its inline styles are in em). The computed value
 * is snapped to whole pixels, which would make fraction bars visibly uneven.
 */
const specifiedBorder = (el: HTMLElement, style: CSSStyleDeclaration, side: string) => {
  const raw = (el.style as any)[`border${side}Width`] as string
  const m = /^(-?[\d.]+)(em|px)$/.exec(raw || '')
  if (m) return m[2] === 'em' ? Number(m[1]) * parseFloat(style.fontSize) : Number(m[1])
  return parseFloat((style as any)[`border${side}Width`]) || 0
}

const svgLength = (length: SVGAnimatedLength, reference: number) => {
  const l = length.baseVal
  if (l.unitType === SVGLength.SVG_LENGTHTYPE_PERCENTAGE) return (l.valueInSpecifiedUnits / 100) * reference
  try {
    return l.value
  } catch {
    return l.valueInSpecifiedUnits
  }
}

/** Map the SVG's user space onto its box, as viewBox + preserveAspectRatio do. */
const svgMatrix = (svg: SVGSVGElement, box: DOMRect): MathPathItem['m'] => {
  const vb = svg.viewBox?.baseVal
  if (!vb || !vb.width || !vb.height) return [1, 0, 0, 1, box.left, box.top]
  const par = svg.preserveAspectRatio.baseVal
  let sx = box.width / vb.width
  let sy = box.height / vb.height
  let tx = 0
  let ty = 0
  if (par.align !== SVGPreserveAspectRatio.SVG_PRESERVEASPECTRATIO_NONE) {
    const s = par.meetOrSlice === SVGPreserveAspectRatio.SVG_MEETORSLICE_SLICE ? Math.max(sx, sy) : Math.min(sx, sy)
    sx = sy = s
    // align 2…10 = xMinYMin … xMaxYMax: x cycles min / mid / max, y steps every three.
    const ax = (par.align - 2) % 3
    const ay = Math.floor((par.align - 2) / 3)
    tx = ((box.width - vb.width * s) * ax) / 2
    ty = ((box.height - vb.height * s) * ay) / 2
  }
  return [sx, 0, 0, sy, box.left + tx - vb.x * sx, box.top + ty - vb.y * sy]
}

const measure = (html: string): MathLayout => {
  const box = getHost()
  box.innerHTML = html
  try {
    const root = (box.querySelector('.katex-html') ?? box.firstElementChild) as HTMLElement | null
    if (!root) return EMPTY_LAYOUT

    const styles = new Map<Element, CSSStyleDeclaration>()
    const styleOf = (el: Element) => {
      let s = styles.get(el)
      if (!s) {
        s = getComputedStyle(el)
        styles.set(el, s)
      }
      return s
    }

    // Writes first: a zero-size marker before every text run sits exactly on its
    // baseline at its start. Reads then share a single layout pass.
    const texts: Text[] = []
    const textWalker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT)
    while (textWalker.nextNode()) {
      const t = textWalker.currentNode as Text
      if (VISIBLE.test(t.data)) texts.push(t)
    }
    const markers = new Map<Text, HTMLElement>()
    const markerEls = new Set<Element>()
    for (const t of texts) {
      const marker = document.createElement('span')
      marker.style.cssText = MARKER_CSS
      t.parentNode!.insertBefore(marker, t)
      markers.set(t, marker)
      markerEls.add(marker)
    }

    const raw: MathItem[] = []
    const bounds = new Bounds()
    const range = document.createRange()
    const ctx = getMeasureCtx()

    // The formula's own box (struts give it its full height and depth).
    root.querySelectorAll('.base').forEach((b) => bounds.addRect(b.getBoundingClientRect()))

    const walker = document.createTreeWalker(root, NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT, {
      acceptNode: (node) => {
        if (node.nodeType === Node.TEXT_NODE) return markers.has(node as Text) ? NodeFilter.FILTER_ACCEPT : NodeFilter.FILTER_SKIP
        const el = node as Element
        if (markerEls.has(el)) return NodeFilter.FILTER_REJECT
        if (el instanceof SVGElement && el.nodeName.toLowerCase() !== 'svg') return NodeFilter.FILTER_REJECT
        if (styleOf(el).display === 'none') return NodeFilter.FILTER_REJECT
        return NodeFilter.FILTER_ACCEPT
      },
    })

    for (let node: Node | null = walker.currentNode; node; node = walker.nextNode()) {
      if (node.nodeType === Node.TEXT_NODE) {
        const t = node as Text
        const parent = t.parentElement
        if (!parent) continue
        const s = styleOf(parent)
        if (s.visibility !== 'visible' || isTransparent(s.color)) continue
        const at = markers.get(t)!.getBoundingClientRect()
        const text = t.data.replace(/[ \t\n\r\f]+/g, ' ')
        const size = parseFloat(s.fontSize)
        const face = `${s.fontStyle} ${s.fontWeight}`
        range.selectNodeContents(t)
        bounds.addRect(range.getBoundingClientRect())
        if (ctx) {
          // Glyph ink can overhang the text box (italic letters, big integrals).
          ctx.font = `${face} ${size}px ${s.fontFamily}`
          const ink = ctx.measureText(text)
          bounds.add(at.left - ink.actualBoundingBoxLeft, at.top - ink.actualBoundingBoxAscent, at.left + ink.actualBoundingBoxRight, at.top + ink.actualBoundingBoxDescent)
        }
        raw.push({ k: 'text', text, x: at.left, y: at.top, size, face, family: s.fontFamily, color: colorOf(s.color) })
        continue
      }

      const el = node as Element
      if (el.nodeName.toLowerCase() === 'svg') {
        measureSvg(el as SVGSVGElement, root, styleOf, raw, bounds)
        continue
      }
      if (!(el instanceof HTMLElement)) continue
      const s = styleOf(el)
      if (s.visibility !== 'visible') continue
      const hasBackground = !isTransparent(s.backgroundColor)
      const borders = SIDES.filter(({ side }) => {
        const style = (s as any)[`border${side}Style`]
        return style !== 'none' && style !== 'hidden' && parseFloat((s as any)[`border${side}Width`]) > 0
      })
      if (!hasBackground && !borders.length) continue
      const r = el.getBoundingClientRect()
      if (hasBackground) raw.push({ k: 'rect', x: r.left, y: r.top, w: r.width, h: r.height, color: colorOf(s.backgroundColor) })
      for (const { side, horizontal, far } of borders) {
        const width = specifiedBorder(el, s, side)
        // Where the (pixel-snapped) border starts in layout; drawn at its true width.
        const snapped = parseFloat((s as any)[`border${side}Width`]) || 0
        const color = colorOf((s as any)[`border${side}Color`])
        const dashed = (s as any)[`border${side}Style`] === 'dashed'
        const item: MathItem = horizontal
          ? { k: 'rect', x: r.left, y: far ? r.bottom - snapped : r.top, w: r.width, h: width, color }
          : { k: 'rect', x: far ? r.right - snapped : r.left, y: r.top, w: width, h: r.height, color }
        if (dashed) item.dashed = true
        raw.push(item)
      }
      bounds.addRect(r)
    }
    range.detach()

    if (bounds.empty) return EMPTY_LAYOUT
    return normalize(raw, bounds)
  } finally {
    box.textContent = ''
  }
}

const measureSvg = (
  svg: SVGSVGElement,
  root: HTMLElement,
  styleOf: (el: Element) => CSSStyleDeclaration,
  out: MathItem[],
  bounds: Bounds,
) => {
  const s = styleOf(svg)
  if (s.visibility !== 'visible') return
  const box = svg.getBoundingClientRect()
  if (!box.width || !box.height) return
  // Stretchy SVGs (√, arrows, braces) are far longer than shown and cut to length
  // by their own viewport and by overflow:hidden wrappers.
  let cx0 = box.left
  let cy0 = box.top
  let cx1 = box.right
  let cy1 = box.bottom
  for (let a = svg.parentElement; a && a !== root.parentElement; a = a.parentElement) {
    const as = styleOf(a)
    if (as.overflowX === 'visible' && as.overflowY === 'visible') continue
    const r = a.getBoundingClientRect()
    cx0 = Math.max(cx0, r.left)
    cy0 = Math.max(cy0, r.top)
    cx1 = Math.min(cx1, r.right)
    cy1 = Math.min(cy1, r.bottom)
  }
  if (cx1 <= cx0 || cy1 <= cy0) return
  const m = svgMatrix(svg, box)
  const vb = svg.viewBox?.baseVal
  const userW = vb && vb.width ? vb.width : box.width
  const userH = vb && vb.height ? vb.height : box.height
  const clip: [number, number, number, number] = [cx0, cy0, cx1 - cx0, cy1 - cy0]
  let drew = false
  svg.querySelectorAll('path, line').forEach((shape) => {
    const ss = styleOf(shape)
    const fill = ss.fill
    const stroke = ss.stroke
    const lineWidth = parseFloat(ss.strokeWidth) || 0
    let d: string | null
    if (shape.nodeName.toLowerCase() === 'line') {
      const line = shape as SVGLineElement
      d = `M${svgLength(line.x1, userW)} ${svgLength(line.y1, userH)}L${svgLength(line.x2, userW)} ${svgLength(line.y2, userH)}`
    } else {
      d = shape.getAttribute('d')
    }
    if (!d) return
    if (shape.nodeName.toLowerCase() === 'path' && !isTransparent(fill) && !fill.startsWith('url(')) {
      out.push({ k: 'path', d, m, clip, color: colorOf(fill), mode: 'fill' })
      drew = true
    }
    if (!isTransparent(stroke) && !stroke.startsWith('url(') && lineWidth > 0) {
      out.push({ k: 'path', d, m, clip, color: colorOf(stroke), mode: 'stroke', lineWidth })
      drew = true
    }
  })
  if (drew) bounds.add(cx0, cy0, cx1, cy1)
}

/** Client px → em, relative to the top-left of the bounds. */
const normalize = (raw: MathItem[], b: Bounds): MathLayout => {
  const k = 1 / MEASURE_PX
  const X = (x: number) => (x - b.x0) * k
  const Y = (y: number) => (y - b.y0) * k
  const items = raw.map((item): MathItem => {
    switch (item.k) {
      case 'text':
        return { ...item, x: X(item.x), y: Y(item.y), size: item.size * k }
      case 'rect':
        return { ...item, x: X(item.x), y: Y(item.y), w: item.w * k, h: item.h * k }
      case 'path': {
        const [a, bb, c, d, e, f] = item.m
        return {
          ...item,
          m: [a * k, bb * k, c * k, d * k, X(e), Y(f)],
          clip: item.clip && [X(item.clip[0]), Y(item.clip[1]), item.clip[2] * k, item.clip[3] * k],
        }
      }
    }
  })
  return { width: (b.x1 - b.x0) * k, height: (b.y1 - b.y0) * k, items }
}
