/**
 * Print layout: where each design page lands on a printed sheet.
 *
 * Pure geometry, shared by the print preview and the printed document so the
 * two cannot drift apart. Lengths are millimetres, origin at the sheet's
 * top-left corner.
 */
import { px2mm } from '@/utils/image'

export type PaperSizeId = 'design' | 'a3' | 'a4' | 'a5' | 'letter' | 'legal' | 'tabloid'
export type Orientation = 'auto' | 'portrait' | 'landscape'
export type MarginPreset = 'none' | 'narrow' | 'normal' | 'wide'
export type ScaleMode = 'fit' | 'fill' | 'actual'
export type QualityId = 'draft' | 'normal' | 'high'

/** Page size names Chromium-based print APIs accept (for a native print path) */
export type NativePageSizeName = 'A3' | 'A4' | 'A5' | 'Legal' | 'Letter' | 'Tabloid'

export interface Size { width: number; height: number }
export interface Box { x: number; y: number; width: number; height: number }

/** Portrait dimensions; orientation is applied per layout */
export const PAPER_SIZES: Record<Exclude<PaperSizeId, 'design'>, Size & { label: string; native: NativePageSizeName }> = {
  a4: { label: 'A4', width: 210, height: 297, native: 'A4' },
  a3: { label: 'A3', width: 297, height: 420, native: 'A3' },
  a5: { label: 'A5', width: 148, height: 210, native: 'A5' },
  letter: { label: 'Letter', width: 215.9, height: 279.4, native: 'Letter' },
  legal: { label: 'Legal', width: 215.9, height: 355.6, native: 'Legal' },
  tabloid: { label: 'Tabloid', width: 279.4, height: 431.8, native: 'Tabloid' },
}

export const MARGIN_MM: Record<MarginPreset, number> = { none: 0, narrow: 6.35, normal: 12.7, wide: 25.4 }

export const QUALITY_DPI: Record<QualityId, number> = { draft: 150, normal: 300, high: 600 }

/** Crop marks start this far outside the trim edge and run this long */
export const CROP_MARK_OFFSET_MM = 3
export const CROP_MARK_LENGTH_MM = 5
/** Room crop marks need around the design (offset + length, plus a little air) */
export const CROP_MARK_SPACE_MM = 10

/**
 * A page bitmap's pixel budget. 64M px is a 256 MB canvas: enough for A3 at
 * 450 DPI, and well inside Chromium's canvas limits.
 */
export const MAX_RENDER_PIXELS = 64_000_000

export interface LayoutOptions {
  paper: PaperSizeId
  orientation: Orientation
  margin: MarginPreset
  scale: ScaleMode
  cropMarks: boolean
}

export interface SheetLayout {
  /** The sheet as it prints, already turned for the orientation */
  sheet: Size
  landscape: boolean
  /** Where the whole design is drawn. Fill and actual size can spill past `clip` */
  image: Box
  /** Printable area; the design is cut to it */
  clip: Box
  /** The part of the design that prints (image ∩ clip). Crop marks frame it */
  trim: Box
}

/** A design's printed size, using the same 300 DPI convention as the editor's mm units */
export const designSizeMm = (px: Size): Size => ({ width: px2mm(px.width), height: px2mm(px.height) })

const intersect = (a: Box, b: Box): Box => {
  const x = Math.max(a.x, b.x)
  const y = Math.max(a.y, b.y)
  return {
    x,
    y,
    width: Math.max(0, Math.min(a.x + a.width, b.x + b.width) - x),
    height: Math.max(0, Math.min(a.y + a.height, b.y + b.height) - y),
  }
}

export function computeSheetLayout(design: Size, options: LayoutOptions): SheetLayout {
  // Paper cut to the design: no margins, unless crop marks need room around it
  if (options.paper === 'design') {
    const m = options.cropMarks ? CROP_MARK_SPACE_MM : 0
    const image = { x: m, y: m, width: design.width, height: design.height }
    return {
      sheet: { width: design.width + 2 * m, height: design.height + 2 * m },
      landscape: design.width > design.height,
      image,
      clip: image,
      trim: image,
    }
  }

  const paper = PAPER_SIZES[options.paper]
  const short = Math.min(paper.width, paper.height)
  const long = Math.max(paper.width, paper.height)
  const landscape = options.orientation === 'landscape' ||
    (options.orientation === 'auto' && design.width > design.height)
  const sheet = landscape ? { width: long, height: short } : { width: short, height: long }

  const m = Math.max(MARGIN_MM[options.margin], options.cropMarks ? CROP_MARK_SPACE_MM : 0)
  const clip = { x: m, y: m, width: sheet.width - 2 * m, height: sheet.height - 2 * m }

  const fitX = clip.width / design.width
  const fitY = clip.height / design.height
  const scale = options.scale === 'actual' ? 1
    : options.scale === 'fill' ? Math.max(fitX, fitY)
    : Math.min(fitX, fitY)

  const width = design.width * scale
  const height = design.height * scale
  const image = {
    x: clip.x + (clip.width - width) / 2,
    y: clip.y + (clip.height - height) / 2,
    width,
    height,
  }
  return { sheet, landscape, image, clip, trim: intersect(image, clip) }
}

/**
 * Bitmap scale (output px per design px) that prints `printed` mm at `dpi`,
 * reduced if the bitmap would exceed the pixel budget.
 */
export function renderScale(designPx: Size, printed: Size, dpi: number, maxPixels = MAX_RENDER_PIXELS): number {
  const wanted = (printed.width / 25.4) * dpi / designPx.width
  const cap = Math.sqrt(maxPixels / (designPx.width * designPx.height))
  return Math.min(wanted, cap)
}

/**
 * Crop marks for a trim box: two hairlines per corner, kept clear of the design.
 * Each line is a zero-height (horizontal) or zero-width (vertical) box.
 */
export function cropMarkLines(trim: Box): Box[] {
  const o = CROP_MARK_OFFSET_MM
  const l = CROP_MARK_LENGTH_MM
  const lines: Box[] = []
  for (const [cx, left] of [[trim.x, true], [trim.x + trim.width, false]] as const) {
    for (const [cy, top] of [[trim.y, true], [trim.y + trim.height, false]] as const) {
      lines.push({ x: left ? cx - o - l : cx + o, y: cy, width: l, height: 0 })
      lines.push({ x: cx, y: top ? cy - o - l : cy + o, width: 0, height: l })
    }
  }
  return lines
}

/** A native printer page size for a layout: a named size, or microns (portrait) for design-sized paper */
export function nativePageSize(paper: PaperSizeId, sheet: Size): NativePageSizeName | Size {
  if (paper !== 'design') return PAPER_SIZES[paper].native
  // Chromium rejects custom sizes under 353 microns on either side
  return {
    width: Math.max(353, Math.round(Math.min(sheet.width, sheet.height) * 1000)),
    height: Math.max(353, Math.round(Math.max(sheet.width, sheet.height) * 1000)),
  }
}

/**
 * Parses "1-3, 5" (1-based, inclusive) into sorted, de-duplicated 0-based
 * page indices. Returns null when any part is malformed or out of range.
 */
export function parsePageRange(input: string, pageCount: number): number[] | null {
  const parts = input.split(',').map((part) => part.trim()).filter(Boolean)
  if (!parts.length) return null
  const pages = new Set<number>()
  for (const part of parts) {
    const match = /^(\d+)(?:\s*-\s*(\d+))?$/.exec(part)
    if (!match) return null
    const start = Number(match[1])
    const end = match[2] === undefined ? start : Number(match[2])
    if (start < 1 || end > pageCount || start > end) return null
    for (let page = start; page <= end; page++) pages.add(page - 1)
  }
  return [...pages].sort((a, b) => a - b)
}
