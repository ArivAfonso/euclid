/**
 * The Download panel's settings and the pure helpers behind them: which pages
 * go out, Figma-style export sizes ("2x", "1920w", "1080h"), the bleed / trim
 * box, output sizes and file names. No DOM or canvas here, so all of it is
 * unit-tested.
 */
import { DefaultDPI, DefaultRatio } from '@/configs/size'
import { MAX_RENDER_PIXELS, parsePageRange } from '@/utils/print/printLayout'

export type ExportFormat = 'image' | 'svg' | 'pdf' | 'pptx' | 'json'
export type RasterFormat = 'png' | 'jpeg' | 'webp' | 'tiff' | 'ico'
export type PageScope = 'current' | 'all' | 'custom' | 'selection'
/** The page's own background, nothing (alpha), or a solid matte color under the design */
export type BackgroundMode = 'page' | 'transparent' | 'color'
/** Keep the bleed around the page, or cut the export to the trim line */
export type BleedMode = 'include' | 'trim'
export type ColorMode = 'color' | 'grayscale'
/** How several files reach the user */
export type Packaging = 'zip' | 'files'
/** Standard: sized for screens. Print: the editor's mm (300 px per inch), print resolutions and crop marks */
export type PdfKind = 'standard' | 'print'
export type PdfCompression = 'png' | 'jpeg'

export interface RasterFormatInfo {
  label: string
  ext: string
  mime: string
  /** Keeps transparency */
  alpha: boolean
  /** Has a quality setting */
  quality: boolean
  /** Carries a DPI in its metadata */
  dpi: boolean
}

export const RASTER_FORMATS: Record<RasterFormat, RasterFormatInfo> = {
  png: { label: 'PNG', ext: 'png', mime: 'image/png', alpha: true, quality: false, dpi: true },
  jpeg: { label: 'JPG', ext: 'jpg', mime: 'image/jpeg', alpha: false, quality: true, dpi: true },
  webp: { label: 'WebP', ext: 'webp', mime: 'image/webp', alpha: true, quality: true, dpi: false },
  tiff: { label: 'TIFF', ext: 'tif', mime: 'image/tiff', alpha: true, quality: false, dpi: true },
  ico: { label: 'ICO', ext: 'ico', mime: 'image/x-icon', alpha: true, quality: false, dpi: false },
}

export const DPI_OPTIONS = [72, 96, 150, 300, 600] as const
export const PDF_DPI_OPTIONS: Record<PdfKind, readonly number[]> = {
  standard: [72, 150, 300],
  print: [150, 300, 600],
}
export const PDF_DEFAULT_DPI: Record<PdfKind, number> = { standard: 150, print: 300 }

/** Quick picks for an export size, like Figma's */
export const SCALE_PRESETS = ['0.5x', '0.75x', '1x', '1.5x', '2x', '3x', '4x', '512w', '1080w', '1920w', '3840w', '1080h'] as const

/** One export size: its scale ("2x", "1920w", "1080h") and the suffix its files get ("@2x") */
export interface ExportSize {
  id: string
  scale: string
  suffix: string
}

export interface ExportPreferences {
  /** Base file name; empty uses the project's name */
  fileName: string
  pages: PageScope
  /** Pages for `custom`, like "1-3, 5" */
  range: string
  packaging: Packaging

  imageFormat: RasterFormat
  sizes: ExportSize[]
  /** 0–1, for JPG and WebP */
  quality: number
  dpi: number
  background: BackgroundMode
  backgroundColor: string
  bleed: BleedMode
  color: ColorMode
  /** Smooth resampling; off keeps hard pixel edges when scaling up (pixel art, QR codes) */
  smoothing: boolean

  svgBackground: boolean
  svgMinify: boolean

  pdfKind: PdfKind
  pdfDpi: number
  pdfCompression: PdfCompression
  pdfQuality: number
  pdfColor: ColorMode
  pdfBackground: boolean
  pdfBleed: BleedMode
  pdfCropMarks: boolean
  /** Author written into PDF and PowerPoint files */
  author: string

  jsonPretty: boolean
}

export const DEFAULT_EXPORT_PREFERENCES: ExportPreferences = {
  fileName: '',
  pages: 'current',
  range: '',
  packaging: 'zip',

  imageFormat: 'png',
  sizes: [{ id: 'size-1', scale: '1x', suffix: '' }],
  quality: 0.92,
  dpi: 300,
  background: 'page',
  backgroundColor: '#ffffff',
  bleed: 'include',
  color: 'color',
  smoothing: true,

  svgBackground: false,
  svgMinify: false,

  pdfKind: 'standard',
  pdfDpi: PDF_DEFAULT_DPI.standard,
  pdfCompression: 'png',
  pdfQuality: 0.9,
  pdfColor: 'color',
  pdfBackground: true,
  pdfBleed: 'include',
  pdfCropMarks: false,
  author: '',

  jsonPretty: false,
}

// ─── Export sizes ─────────────────────────────────────────────

export interface ScaleSpec {
  /** x: a multiple of the design size; w / h: that many pixels wide / high */
  kind: 'x' | 'w' | 'h'
  value: number
}

export const MAX_SCALE = 10
/** Longest side a bitmap may have (Chromium handles 32767, but memory runs out well before) */
export const MAX_SIDE_PX = 16384

/** Figma's size syntax: "2x" (or just "2"), "1920w", "1080h". Null when it doesn't parse or is out of range */
export function parseScaleSpec(input: string): ScaleSpec | null {
  const match = /^\s*(\d*\.?\d+)\s*([xwh])?\s*$/i.exec(input)
  if (!match) return null
  const kind = (match[2]?.toLowerCase() ?? 'x') as ScaleSpec['kind']
  const value = kind === 'x' ? Number(match[1]) : Math.round(Number(match[1]))
  if (!(value > 0)) return null
  if (kind === 'x' && value > MAX_SCALE) return null
  if (kind !== 'x' && value > MAX_SIDE_PX) return null
  return { kind, value }
}

export const formatScaleSpec = (spec: ScaleSpec): string => `${spec.value}${spec.kind}`

/** The suffix a size gets by default: none at 1x, "@2x" for multiples, "-1920w" for fixed sizes */
export function defaultSuffix(scale: string): string {
  const spec = parseScaleSpec(scale)
  if (!spec || (spec.kind === 'x' && spec.value === 1)) return ''
  return spec.kind === 'x' ? `@${spec.value}x` : `-${spec.value}${spec.kind}`
}

export interface Size { width: number; height: number }
export interface Area extends Size { left: number; top: number }

/** Output pixels per design pixel for a size, given what is being exported */
export function scaleFor(spec: ScaleSpec, area: Size): number {
  if (spec.kind === 'w') return spec.value / area.width
  if (spec.kind === 'h') return spec.value / area.height
  return spec.value
}

/** A scale reduced, if needed, so the bitmap stays inside the pixel and side budgets */
export function clampScale(area: Size, scale: number, maxPixels = MAX_RENDER_PIXELS, maxSide = MAX_SIDE_PX): number {
  if (!(area.width > 0 && area.height > 0)) return scale
  const bySide = maxSide / Math.max(area.width, area.height)
  const byArea = Math.sqrt(maxPixels / (area.width * area.height))
  return Math.min(scale, bySide, byArea)
}

export const outputSize = (area: Size, scale: number): Size => ({
  width: Math.max(1, Math.round(area.width * scale)),
  height: Math.max(1, Math.round(area.height * scale)),
})

// ─── Bleed ────────────────────────────────────────────────────

/** The bleed in design px, measured the way the editor draws its red trim line (see useCommon) */
export const bleedInsetPx = (clipMm: unknown): number => Math.max(0, Number(clipMm) || 0) * DefaultDPI / DefaultRatio

/** The trim box inside an artboard; the whole artboard when there is no bleed to cut */
export function trimArea(bounds: Area, inset: number): Area {
  if (!(inset > 0) || inset * 2 >= bounds.width || inset * 2 >= bounds.height) return bounds
  return {
    left: bounds.left + inset,
    top: bounds.top + inset,
    width: bounds.width - 2 * inset,
    height: bounds.height - 2 * inset,
  }
}

// ─── Pages ────────────────────────────────────────────────────

/**
 * 0-based page indices to export, in order. A selection lives on the current
 * page. Null for a custom range that doesn't parse.
 */
export function resolvePages(scope: PageScope, range: string, pageCount: number, currentIndex: number): number[] | null {
  if (scope === 'all') return Array.from({ length: pageCount }, (_, i) => i)
  if (scope === 'custom') return parsePageRange(range, pageCount)
  return pageCount > 0 ? [Math.min(Math.max(0, currentIndex), pageCount - 1)] : []
}

// ─── File names ───────────────────────────────────────────────

/** Strips what Windows and macOS refuse in file names; the fallback when nothing is left */
export function sanitizeFileName(name: string, fallback = 'euclid'): string {
  const cleaned = name
    .replace(FORBIDDEN_IN_NAMES, '-')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/^[.\s-]+|[.\s]+$/g, '')
    .slice(0, 120)
  return cleaned || fallback
}

/** "page-03" for page 3 of 12: padded so the files sort in page order */
export function pageLabel(pageIndex: number, pageCount: number): string {
  const digits = String(Math.max(1, pageCount)).length
  return `page-${String(pageIndex + 1).padStart(Math.max(2, digits), '0')}`
}

// eslint-disable-next-line no-control-regex
const FORBIDDEN_IN_NAMES = /[\\/:*?"<>|\u0000-\u001f]+/g

export function buildFileName(parts: { base: string; page?: string; suffix?: string; ext: string }): string {
  const page = parts.page ? `-${parts.page}` : ''
  // A suffix keeps its leading "-" / "@" ("-1920w", "@2x"); only characters file systems refuse go
  const suffix = (parts.suffix ?? '').replace(FORBIDDEN_IN_NAMES, '-').trim()
  return `${parts.base}${page}${suffix}.${parts.ext}`
}

/** Keeps names unique: a second "poster.png" becomes "poster-2.png" */
export function dedupeNames(names: string[]): string[] {
  const used = new Set<string>()
  return names.map((name) => {
    const dot = name.lastIndexOf('.')
    const stem = dot > 0 ? name.slice(0, dot) : name
    const ext = dot > 0 ? name.slice(dot) : ''
    let candidate = name
    for (let n = 2; used.has(candidate.toLowerCase()); n++) candidate = `${stem}-${n}${ext}`
    used.add(candidate.toLowerCase())
    return candidate
  })
}

/** "1 file", "6 files" */
export const fileCountLabel = (count: number): string => `${count} ${count === 1 ? 'file' : 'files'}`
