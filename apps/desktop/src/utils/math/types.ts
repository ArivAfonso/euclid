/** Alignment of the lines of a multi-line formula. */
export type MathAlign = 'left' | 'center' | 'right'

/** 0 regular · 1 medium · 2 bold · 3 heavy. */
export type MathWeight = 0 | 1 | 2 | 3

/** How a formula looks: everything but the LaTeX. Lengths are px on the page. */
export interface MathStyle {
  /** Base font size (KaTeX draws its glyphs at 1.21× this, as on the web). */
  fontSize: number
  color: string
  weight: MathWeight
  /** Display style (big operators, limits above / below) or compact inline style. */
  display: boolean
  /** How the lines of a multi-line formula line up. */
  align: MathAlign
  /** Row spacing of multi-line formulas, matrices and cases (1 = normal). */
  lineSpacing: number
  /** Background fill; '' for none. */
  background: string
  radius: number
  padding: number
}

export interface MathDraft {
  expression: string
  style: MathStyle
}

/**
 * Positions are in em of the base font size (multiply by `fontSize` for px),
 * measured from the top-left of the formula's box.
 */
export type MathItem = MathTextItem | MathRectItem | MathPathItem

export interface MathTextItem {
  k: 'text'
  text: string
  /** Start of the text on its baseline. */
  x: number
  y: number
  size: number
  /** CSS font-style and font-weight, e.g. `italic 400`. */
  face: string
  family: string
  /** null: the formula's color. */
  color: string | null
}

export interface MathRectItem {
  k: 'rect'
  x: number
  y: number
  w: number
  h: number
  color: string | null
  dashed?: boolean
}

export interface MathPathItem {
  k: 'path'
  /** SVG path data, in the coordinates of `m`. */
  d: string
  /** Path coordinates → layout em: [a, b, c, d, e, f] as in DOMMatrix. */
  m: [number, number, number, number, number, number]
  /** Visible region [x, y, w, h] in em (stretchy SVGs are cut to length). */
  clip: [number, number, number, number] | null
  color: string | null
  /** Filled glyph-like shape, or a stroked line `lineWidth` path units wide. */
  mode: 'fill' | 'stroke'
  lineWidth?: number
}

export interface MathLayout {
  width: number
  height: number
  items: MathItem[]
}

export interface MathLayoutResult {
  layout: MathLayout
  /** The LaTeX doesn't parse; `layout` then shows the source in red. */
  error: string | null
}
