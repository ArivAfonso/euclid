/**
 * Draws any page for export straight from its saved data, the way printing
 * and thumbnails do (see renderPrintPage), so every page exports the same way
 * without being opened in the editor. Fonts must already be loaded.
 */
import { Rect, StaticCanvas, type FabricObject } from 'fabric'
import type { FieldContext } from '@/extension/text/textFields'
import { refreshFields } from '@/extension/text/richTextCommands'
import { richTextboxesIn } from '@/extension/text/textInteractions'
import { WorkSpaceDrawType, WorkSpaceThumbType } from '@/configs/canvas'
import { ElementNames } from '@/types/elements'
import type { Template } from '@/types/canvas'
import { normalizeProjectTemplate } from '@/utils/projectImport'
import { enlivenObject, getTemplateBounds, OBJECT_LOAD_TIMEOUT_MS } from '@/utils/templateThumbnail'
import { bleedInsetPx, trimArea, type Area, type BackgroundMode, type BleedMode } from './exportOptions'

export interface PageRenderOptions {
  /** The part of the page to draw, in design px (the artboard, or its trim box) */
  area: Area
  /** Output px per design px */
  scale: number
  background: BackgroundMode
  /** The matte for `background: 'color'` */
  backgroundColor?: string
  /** Smooth image resampling; off keeps hard pixel edges */
  smoothing?: boolean
  /** Page number, page count… for the page's text fields */
  fieldContext?: FieldContext
  /**
   * The caller draws objects itself (PowerPoint export): the canvas only
   * carries the objects and the scale, without allocating a page-sized bitmap
   */
  virtual?: boolean
}

/** What a page exports: its artboard, or the trim box inside the bleed */
export function pageArea(template: Partial<Template>, bleed: BleedMode): Area {
  const bounds = getTemplateBounds(template)
  return bleed === 'trim' ? trimArea(bounds, bleedInsetPx(template.clip)) : bounds
}

/**
 * Starts loading every font the pages use. Text is measured as it loads, so a
 * page that was never opened in this session would otherwise fall back to a
 * default font. Faces that aren't declared are skipped.
 */
export async function preloadTemplateFonts(templates: Partial<Template>[]): Promise<void> {
  if (typeof document === 'undefined' || !document.fonts) return
  const faces = new Set<string>()
  for (const template of templates) collectFontFaces(template.objects ?? [], DEFAULT_FACE, faces)
  await Promise.allSettled([...faces].map((face) => document.fonts.load(face)))
}

interface FontFace { family: string; weight: string; style: string }
const DEFAULT_FACE: FontFace = { family: '', weight: 'normal', style: 'normal' }

/** First family of a CSS family list, without quotes */
export const primaryFontFamily = (family: unknown): string =>
  String(family ?? '').split(',')[0].trim().replace(/^["']|["']$/g, '')

/**
 * Every face (family, weight, style) the objects draw with, as CSS font
 * shorthands. Walks the whole saved data, so per-character styles, group
 * children, table cells and chart fonts count too.
 */
export function collectFontFaces(node: unknown, inherited: FontFace, out: Set<string>): Set<string> {
  if (Array.isArray(node)) {
    for (const item of node) collectFontFaces(item, inherited, out)
    return out
  }
  if (!node || typeof node !== 'object') return out
  const record = node as Record<string, unknown>
  const face: FontFace = {
    family: typeof record.fontFamily === 'string' ? primaryFontFamily(record.fontFamily) : inherited.family,
    weight: record.fontWeight !== undefined && record.fontWeight !== '' ? String(record.fontWeight) : inherited.weight,
    style: typeof record.fontStyle === 'string' && record.fontStyle ? record.fontStyle : inherited.style,
  }
  if (face.family && ('fontFamily' in record || 'fontWeight' in record || 'fontStyle' in record)) {
    out.add(`${face.style === 'italic' || face.style === 'oblique' ? 'italic ' : ''}${face.weight} 16px "${face.family}"`)
  }
  for (const [key, value] of Object.entries(record)) {
    if (value && typeof value === 'object' && key !== 'path' && key !== 'points') collectFontFaces(value, face, out)
  }
  return out
}

/** Export leaves out editor overlays, guides, hidden layers and elements marked "don't export" */
const isExportable = (obj: any, keepArtboard: boolean) =>
  !!obj &&
  !WorkSpaceThumbType.includes(obj.id) &&
  (keepArtboard || obj.id !== WorkSpaceDrawType) &&
  obj.showInExport !== false &&
  obj.visible !== false &&
  String(obj.type).toLowerCase() !== ElementNames.REFERENCELINE

/**
 * Loads the page into an off-screen canvas framed on `area`, hands it to `use`
 * (draw it, read its SVG, find its links …) and frees it afterwards.
 */
export async function withPageCanvas<T>(
  source: Partial<Template>,
  options: PageRenderOptions,
  use: (canvas: StaticCanvas) => T | Promise<T>,
): Promise<T> {
  const template = normalizeProjectTemplate(source)
  const keepArtboard = options.background === 'page'
  const serialized = (template.objects as any[]).filter((obj) => isExportable(obj, keepArtboard))
  // An object that fails to load (broken image URL, CORS) is skipped rather than failing the page
  const hydrated = (await Promise.all(serialized.map((obj) => enlivenObject(obj, OBJECT_LOAD_TIMEOUT_MS))))
    .filter((obj): obj is FabricObject => !!obj)
  if (options.fieldContext) {
    for (const textbox of richTextboxesIn(hydrated)) refreshFields(textbox, options.fieldContext)
  }

  const { area, scale } = options
  const canvas = new StaticCanvas(undefined, {
    width: options.virtual ? 1 : Math.max(1, Math.round(area.width * scale)),
    height: options.virtual ? 1 : Math.max(1, Math.round(area.height * scale)),
    renderOnAddRemove: false,
    enableRetinaScaling: false,
    skipOffscreen: !options.virtual,
    imageSmoothingEnabled: options.smoothing !== false,
  })

  try {
    canvas.setViewportTransform([scale, 0, 0, scale, -area.left * scale, -area.top * scale])
    if (options.background === 'color') {
      // A real shape rather than backgroundColor, so it lands in SVG exports in the right place too
      canvas.add(new Rect({
        left: area.left,
        top: area.top,
        width: area.width,
        height: area.height,
        originX: 'left',
        originY: 'top',
        fill: options.backgroundColor || '#ffffff',
        strokeWidth: 0,
        objectCaching: false,
      }))
    }
    for (const obj of hydrated) {
      // The artboard carries the page fill; SVG export skips it unless told otherwise
      if ((obj as any).id === WorkSpaceDrawType) obj.excludeFromExport = false
      canvas.add(obj)
    }
    return await use(canvas)
  } finally {
    // dispose() returns a promise; a failed cleanup must not surface as an unhandled rejection
    void canvas.dispose().catch(() => undefined)
  }
}

/**
 * Draws the page and passes its bitmap to `use` before the canvas is freed
 * (encode it there; the element is gone afterwards). The bitmap may be
 * changed in place (grayscale, flattening).
 */
export function withPageBitmap<T>(
  source: Partial<Template>,
  options: PageRenderOptions,
  use: (bitmap: HTMLCanvasElement, canvas: StaticCanvas) => T | Promise<T>,
): Promise<T> {
  return withPageCanvas(source, options, (canvas) => {
    if (options.background === 'page') {
      // Like printing: a plain color fill also goes under the artboard, so antialiased edges don't show through
      const fill = normalizeProjectTemplate(source).workSpace?.fill
      if (typeof fill === 'string' && fill) canvas.backgroundColor = fill
    }
    canvas.renderAll()
    return use(canvas.getElement(), canvas)
  })
}

/** The page as SVG, framed on `area` (design px, so 1 SVG unit = 1 design px) */
export function renderPageSVG(source: Partial<Template>, options: Omit<PageRenderOptions, 'scale' | 'smoothing'>): Promise<string> {
  const { area } = options
  return withPageCanvas(source, { ...options, scale: 1 }, (canvas) => canvas.toSVG({
    viewBox: { x: area.left, y: area.top, width: area.width, height: area.height },
    width: `${round(area.width)}px`,
    height: `${round(area.height)}px`,
  }))
}

const round = (value: number) => Math.round(value * 100) / 100

// ─── Selection ────────────────────────────────────────────────

/** The selection's box on the page, in design px */
export function selectionArea(object: FabricObject): Area {
  const rect = object.getBoundingRect()
  return { left: rect.left, top: rect.top, width: rect.width, height: rect.height }
}

/** Just the selected elements, on a transparent bitmap */
export function renderSelectionBitmap(object: FabricObject, scale: number): HTMLCanvasElement {
  return object.toCanvasElement({ multiplier: scale, enableRetinaScaling: false })
}

/** Just the selected elements as an SVG document */
export function renderSelectionSVG(object: FabricObject): string {
  const area = selectionArea(object)
  return [
    '<?xml version="1.0" encoding="UTF-8" standalone="no" ?>',
    `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" version="1.1" width="${round(area.width)}px" height="${round(area.height)}px" viewBox="${round(area.left)} ${round(area.top)} ${round(area.width)} ${round(area.height)}" xml:space="preserve">`,
    object.toSVG(),
    '</svg>',
  ].join('\n')
}

/** Collapses the line breaks and indents between SVG tags (never inside text) */
export const minifySVG = (svg: string): string => svg.replace(/>\s*\n\s*</g, '><').trim()
