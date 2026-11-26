/**
 * Pure helpers behind the PowerPoint export (see utils/pptExport): slide
 * sizing, placing a Fabric object's box on a slide, colors, dashes, fonts, and
 * a fix-up of pptxgenjs's slide XML. No canvas here, so all of it is
 * unit-tested.
 */
import { Color, Point, util, type TMat2D } from 'fabric'
import type { Area } from './exportOptions'

/** Design px per inch: what the editor's px mean on a slide */
export const PX_PER_INCH = 96
export const PT_PER_INCH = 72
/** PowerPoint's slide size limits, in inches */
export const MIN_SLIDE_INCHES = 1
export const MAX_SLIDE_INCHES = 56
/** Smallest box pptxgenjs gets; a zero size makes it fall back to one inch */
export const MIN_BOX_INCHES = 0.001

// ─── Slide size and page placement ───────────────────────────

export interface SlideSize {
  /** Inches */
  width: number
  height: number
}

/**
 * Slide size for a deck whose first page is `area` (design px): 96 px per inch,
 * scaled as a whole when PowerPoint's 1–56 inch limits require it.
 */
export function slideSizeFor(area: Pick<Area, 'width' | 'height'>): SlideSize {
  const width = Math.max(1, area.width) / PX_PER_INCH
  const height = Math.max(1, area.height) / PX_PER_INCH
  let scale = 1
  if (Math.max(width, height) > MAX_SLIDE_INCHES) scale = MAX_SLIDE_INCHES / Math.max(width, height)
  if (Math.min(width, height) * scale < MIN_SLIDE_INCHES) scale = Math.min(MIN_SLIDE_INCHES / Math.min(width, height), MAX_SLIDE_INCHES / Math.max(width, height))
  return { width: width * scale, height: height * scale }
}

/** Where a page lands on a slide: inches per design px and the top-left offset */
export interface SlideFrame {
  /** The part of the page shown, in design px */
  area: Area
  inPerPx: number
  /** Inches from the slide's top-left to the page's */
  offsetX: number
  offsetY: number
  /** The page covers the whole slide (no letterboxing) */
  fills: boolean
}

/** Fits a page into the slide (all slides of a deck share one size), centered */
export function frameFor(area: Area, slide: SlideSize): SlideFrame {
  const inPerPx = Math.min(slide.width / Math.max(1, area.width), slide.height / Math.max(1, area.height))
  const width = area.width * inPerPx
  const height = area.height * inPerPx
  return {
    area,
    inPerPx,
    offsetX: (slide.width - width) / 2,
    offsetY: (slide.height - height) / 2,
    fills: Math.abs(width - slide.width) < slide.width * 0.005 && Math.abs(height - slide.height) < slide.height * 0.005,
  }
}

export const slideX = (frame: SlideFrame, pageX: number) => frame.offsetX + (pageX - frame.area.left) * frame.inPerPx
export const slideY = (frame: SlideFrame, pageY: number) => frame.offsetY + (pageY - frame.area.top) * frame.inPerPx
/** Design px → points on the slide */
export const pxToPt = (frame: SlideFrame, px: number) => px * frame.inPerPx * PT_PER_INCH

export interface LocalRect {
  x: number
  y: number
  width: number
  height: number
}

/** A box as PowerPoint wants it: unrotated position and size in inches, then a rotation about its center */
export interface SlideBox {
  x: number
  y: number
  w: number
  h: number
  rotate: number
  flipH: boolean
  flipV: boolean
}

export const normalizeDegrees = (angle: number) => {
  const value = ((angle % 360) + 360) % 360
  return Math.abs(value - 360) < 1e-6 ? 0 : value
}

export interface MatrixParts {
  angle: number
  scaleX: number
  scaleY: number
  skewX: number
  /** The matrix mirrors (shown as a vertical flip plus a half turn) */
  flipped: boolean
}

/** fabric's decomposition, with a mirror reported as a flag and positive scales */
export function decompose(matrix: TMat2D): MatrixParts {
  const parts = util.qrDecompose(matrix)
  return {
    angle: parts.angle,
    scaleX: Math.abs(parts.scaleX),
    scaleY: Math.abs(parts.scaleY),
    skewX: parts.skewX,
    flipped: parts.scaleY < 0,
  }
}

/**
 * Places a rectangle given in an object's own coordinates (origin at its
 * center, before scaling) on the slide, through the object's full transform.
 * Null when the transform skews, which PowerPoint boxes can't show.
 */
export function placeBox(matrix: TMat2D, local: LocalRect, frame: SlideFrame): SlideBox | null {
  const parts = decompose(matrix)
  if (Math.abs(parts.skewX) > 0.05) return null
  const center = util.transformPoint(new Point(local.x + local.width / 2, local.y + local.height / 2), matrix)
  const width = local.width * parts.scaleX
  const height = local.height * parts.scaleY
  return {
    x: slideX(frame, center.x - width / 2),
    y: slideY(frame, center.y - height / 2),
    w: Math.max(MIN_BOX_INCHES, width * frame.inPerPx),
    h: Math.max(MIN_BOX_INCHES, height * frame.inPerPx),
    rotate: normalizeDegrees(parts.angle),
    flipH: false,
    flipV: parts.flipped,
  }
}

/**
 * The box of a rotated bitmap: `rect` is measured in a frame turned by
 * `angle` degrees around `center` (page px), relative to that center.
 */
export function placeRotatedRect(center: { x: number; y: number }, angle: number, rect: { minX: number; minY: number; maxX: number; maxY: number }, frame: SlideFrame): SlideBox {
  const theta = (angle * Math.PI) / 180
  const dx = (rect.minX + rect.maxX) / 2
  const dy = (rect.minY + rect.maxY) / 2
  const cx = center.x + dx * Math.cos(theta) - dy * Math.sin(theta)
  const cy = center.y + dx * Math.sin(theta) + dy * Math.cos(theta)
  const width = rect.maxX - rect.minX
  const height = rect.maxY - rect.minY
  return {
    x: slideX(frame, cx - width / 2),
    y: slideY(frame, cy - height / 2),
    w: Math.max(MIN_BOX_INCHES, width * frame.inPerPx),
    h: Math.max(MIN_BOX_INCHES, height * frame.inPerPx),
    rotate: normalizeDegrees(angle),
    flipH: false,
    flipV: false,
  }
}

/**
 * A straight line from `start` to `end` (page px) as PowerPoint's line shape:
 * its bounding box, flipped so the line begins at `start`.
 */
export function placeLine(start: { x: number; y: number }, end: { x: number; y: number }, frame: SlideFrame): SlideBox {
  const left = Math.min(start.x, end.x)
  const top = Math.min(start.y, end.y)
  return {
    x: slideX(frame, left),
    y: slideY(frame, top),
    w: Math.max(MIN_BOX_INCHES, Math.abs(end.x - start.x) * frame.inPerPx),
    h: Math.max(MIN_BOX_INCHES, Math.abs(end.y - start.y) * frame.inPerPx),
    rotate: 0,
    flipH: start.x > end.x,
    flipV: start.y > end.y,
  }
}

// ─── Colors ──────────────────────────────────────────────────

export interface PptColor {
  /** RRGGBB */
  hex: string
  /** 0–1 */
  alpha: number
}

const NO_COLOR = new Set(['', 'none', 'transparent', 'null', 'undefined'])

/** A CSS color as PowerPoint hex plus alpha; null for no paint, gradients and patterns */
export function parseColor(value: unknown): PptColor | null {
  if (typeof value !== 'string') return null
  if (NO_COLOR.has(value.trim().toLowerCase())) return null
  const color = new Color(value)
  const [, , , alpha = 1] = color.getSource()
  if (!(alpha > 0)) return null
  return { hex: color.toHex().toUpperCase(), alpha }
}

/** PowerPoint transparency (0–100) of a color drawn at an opacity */
export const transparencyOf = (alpha: number, opacity = 1) =>
  Math.round(Math.max(0, Math.min(1, 1 - alpha * opacity)) * 100)

/** A fill PowerPoint can draw natively: none, or one solid color */
export const isSolidPaint = (value: unknown) => value === null || value === undefined || typeof value === 'string'

// ─── Lines ───────────────────────────────────────────────────

export type PptDash = 'solid' | 'dash' | 'dashDot' | 'lgDash' | 'lgDashDot' | 'lgDashDotDot' | 'sysDash' | 'sysDot'

/**
 * PowerPoint only has preset dashes, measured in line widths: picks the one
 * closest to a canvas dash array.
 */
export function dashTypeFor(dashArray: unknown, strokeWidth: number): PptDash {
  if (!Array.isArray(dashArray) || !dashArray.length) return 'solid'
  const values = dashArray.map(Number).filter((n) => n > 0)
  if (!values.length) return 'solid'
  const width = Math.max(0.5, strokeWidth)
  const dash = values[0] / width
  const hasDot = values.length >= 4 && values[2] / width <= 1.5
  if (dash <= 1.5) return 'sysDot'
  if (hasDot) return dash >= 6 ? 'lgDashDot' : 'dashDot'
  if (dash <= 3.5) return 'sysDash'
  if (dash >= 7) return 'lgDash'
  return 'dash'
}

// ─── Fonts ───────────────────────────────────────────────────

/** The family PowerPoint should ask for: the first of a CSS list, without quotes or a "Variable" suffix */
export function fontFaceFor(family: unknown): string {
  const first = String(family ?? '').split(',')[0].trim().replace(/^["']|["']$/g, '')
  return first.replace(/\s+Variable$/i, '').trim() || 'Calibri'
}

/**
 * Fonts installed with Windows or Office on every machine. Text in any other
 * font can be exported as an image so it keeps its look where the font is
 * missing.
 */
export const SYSTEM_FONTS = new Set([
  'arial', 'arial black', 'arial narrow', 'arial rounded mt bold', 'bahnschrift', 'baskerville old face', 'bauhaus 93',
  'bell mt', 'berlin sans fb', 'bernard mt condensed', 'bodoni mt', 'book antiqua', 'bookman old style', 'bradley hand itc',
  'britannic bold', 'broadway', 'brush script mt', 'calibri', 'calibri light', 'californian fb', 'cambria', 'cambria math',
  'candara', 'castellar', 'centaur', 'century', 'century gothic', 'century schoolbook', 'colonna mt', 'comic sans ms',
  'consolas', 'constantia', 'cooper black', 'copperplate gothic bold', 'copperplate gothic light', 'corbel', 'courier new',
  'curlz mt', 'elephant', 'engravers mt', 'eras bold itc', 'eras demi itc', 'eras light itc', 'eras medium itc',
  'felix titling', 'footlight mt light', 'forte', 'franklin gothic heavy', 'franklin gothic medium',
  'franklin gothic medium cond', 'freestyle script', 'french script mt', 'garamond', 'georgia', 'gigi', 'gill sans mt',
  'gill sans mt condensed', 'gill sans ultra bold', 'gill sans ultra bold condensed', 'gloucester mt extra condensed',
  'goudy old style', 'goudy stout', 'haettenschweiler', 'harlow solid italic', 'harrington', 'high tower text', 'impact',
  'imprint mt shadow', 'informal roman', 'jokerman', 'juice itc', 'kristen itc', 'kunstler script', 'lucida blackletter',
  'lucida bright', 'lucida calligraphy', 'lucida console', 'lucida fax', 'lucida handwriting', 'lucida sans',
  'lucida sans typewriter', 'lucida sans unicode', 'magneto', 'maiandra gd', 'marlett', 'matura mt script capitals',
  'microsoft himalaya', 'microsoft jhenghei', 'microsoft new tai lue', 'microsoft phagspa', 'microsoft sans serif',
  'microsoft tai le', 'microsoft yahei', 'microsoft yi baiti', 'mingliu', 'mistral', 'modern no 20', 'mongolian baiti',
  'monotype corsiva', 'ms outlook', 'ms reference sans serif', 'ms reference specialty', 'mt extra', 'niagara engraved',
  'niagara solid', 'old english text mt', 'onyx', 'palace script mt', 'palatino linotype', 'papyrus', 'parchment',
  'perpetua', 'perpetua titling mt', 'playbill', 'poor richard', 'pristina', 'rage italic', 'ravie', 'rockwell',
  'rockwell condensed', 'rockwell extra bold', 'script mt bold', 'segoe print', 'segoe script', 'segoe ui',
  'segoe ui black', 'segoe ui emoji', 'segoe ui historic', 'segoe ui light', 'segoe ui semibold', 'segoe ui semilight',
  'segoe ui symbol', 'showcard gothic', 'simsun', 'sitka banner', 'sitka display', 'sitka heading', 'sitka small',
  'sitka subheading', 'sitka text', 'snap itc', 'stencil', 'sylfaen', 'symbol', 'tahoma', 'tempus sans itc',
  'times new roman', 'trebuchet ms', 'tw cen mt', 'tw cen mt condensed', 'tw cen mt condensed extra bold', 'verdana',
  'viner hand itc', 'vivaldi', 'vladimir script', 'webdings', 'wingdings', 'wingdings 2', 'wingdings 3',
])

export const isSystemFont = (family: unknown) => SYSTEM_FONTS.has(fontFaceFor(family).toLowerCase())

// ─── Lists ───────────────────────────────────────────────────

/** PowerPoint's autonumber scheme for a list number style */
export const NUMBER_SCHEMES: Record<string, string> = {
  decimal: 'arabicPeriod',
  'lower-alpha': 'alphaLcPeriod',
  'upper-alpha': 'alphaUcPeriod',
  'lower-roman': 'romanLcPeriod',
  'upper-roman': 'romanUcPeriod',
}

/** A bullet character as the 4-digit hex code pptxgenjs wants */
export const bulletCode = (char: string) => (char.codePointAt(0) ?? 0x2022).toString(16).toUpperCase().padStart(4, '0').slice(-4)

// ─── XML fix-up ──────────────────────────────────────────────

/**
 * pptxgenjs writes a paragraph's properties before every run in it, which
 * breaks the schema (PowerPoint may offer to repair the file). Keeps only the
 * first `<a:pPr>` of each paragraph.
 */
export function keepFirstParagraphProperties(xml: string): string {
  return xml.replace(/<a:p>([\s\S]*?)<\/a:p>/g, (_match, inner: string) => {
    let seen = false
    const fixed = inner.replace(/<a:pPr\b[^>]*?(?:\/>|>[\s\S]*?<\/a:pPr>)/g, (pPr) => {
      if (seen) return ''
      seen = true
      return pPr
    })
    return `<a:p>${fixed}</a:p>`
  })
}

// ─── Text ────────────────────────────────────────────────────

/** fabric draws a line's glyphs in a box 1.13 em tall, the baseline 0.222 of it above the bottom */
export const FONT_SIZE_MULT = 1.13
export const FONT_SIZE_FRACTION = 0.222
/** With exact line spacing, PowerPoint puts the first baseline about this far down the line */
export const PPT_BASELINE_RATIO = 0.8

/**
 * How far to move a text box (design px, positive = down) so PowerPoint's
 * first baseline lands where the canvas draws it, for a line of `glyph` px
 * spaced `advance` px apart.
 */
export function baselineShift(glyph: number, advance: number): number {
  return glyph * (1 - FONT_SIZE_FRACTION) - advance * PPT_BASELINE_RATIO
}
