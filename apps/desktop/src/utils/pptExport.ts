/**
 * PowerPoint (.pptx) export.
 *
 * Every page becomes one slide. The page is loaded off-screen, the way PDF and
 * image exports draw it (utils/export/renderPage), and each element goes out
 * as the most editable thing that still looks the same:
 *
 * - text boxes as native PowerPoint text: fonts, sizes, colors, bold / italic /
 *   underline / strike, links, lists, paragraph spacing, columns, and the
 *   canvas's own line breaks;
 * - rectangles, ellipses, triangles, lines, polygons and paths as native shapes
 *   with their fill, outline and dashes;
 * - photos as native pictures with their crop, flip, rotation and opacity;
 * - groups as their parts.
 *
 * Anything PowerPoint can't reproduce (gradients, effects, masks, filters,
 * warps, charts, tables, QR codes, curved text …), and text in fonts PowerPoint
 * may not have when that option is on, becomes a picture of exactly what the
 * canvas draws, placed and rotated like the element.
 *
 * Positions come from Fabric's own transforms, so origins, groups, rotation,
 * flips and the page's position on the canvas all carry over.
 */

import PptxGenJS from 'pptxgenjs'
import { Point, util, type FabricObject, type StaticCanvas } from 'fabric'
import type { Template } from '@/types/canvas'
import type { FieldContext } from '@/extension/text/textFields'
import type { ParagraphStyle } from '@/extension/text/richTextTypes'
import { resolveListStyle } from '@/extension/text/listMarkers'
import { effectsPadding } from '@/extension/effects/paintLayers'
import { hasIndividualCorners } from '@/extension/util/cornerClip'
import { WorkSpaceDrawType } from '@/configs/canvas'
import { warpedBoxSize } from './warp'
import { pageArea, preloadTemplateFonts, withPageCanvas } from './export/renderPage'
import {
  NUMBER_SCHEMES,
  baselineShift, bulletCode, dashTypeFor, decompose, fontFaceFor, frameFor, isSolidPaint, isSystemFont,
  keepFirstParagraphProperties, parseColor, placeBox, placeLine, placeRotatedRect, pxToPt, slideSizeFor, transparencyOf,
  type LocalRect, type SlideBox, type SlideFrame,
} from './export/pptxHelpers'

/**
 * Options for PPTX export
 */
export interface PPTOptions {
  /** Output filename (without extension), used as the deck's title */
  fileName?: string
  /** Author name for document metadata */
  author?: string
  /** Pixel density of elements exported as pictures, in dots per inch of the slide */
  rasterizeDPI?: number
  /** Callback for progress updates (0-100) */
  onProgress?: (percent: number) => void
  /**
   * When true, text in fonts that aren't installed with Windows / Office is
   * exported as a picture, so it looks right where the font is missing. When
   * false, all text stays editable.
   * @default true
   */
  rasterizeUncommonFonts?: boolean
  /** For text fields: the project name, each page's number and the page count */
  fieldContext?: Omit<FieldContext, 'pageNumber' | 'pageCount'> & {
    pageNumbers?: number[]
    pageCount?: number
  }
}

/** What an export produced, for a summary toast */
export interface PPTReport {
  slides: number
  /** Elements exported as editable PowerPoint objects */
  native: number
  /** Elements exported as pictures */
  pictures: number
  /** Elements that couldn't be exported at all (an image that failed to load …) */
  skipped: number
}

const DEFAULT_OPTIONS: PPTOptions = {
  fileName: 'euclid-presentation',
  author: 'Euclid',
  rasterizeDPI: 192,
  rasterizeUncommonFonts: true,
}

export const PPTX_MIME_TYPE = 'application/vnd.openxmlformats-officedocument.presentationml.presentation'

/** Pictures larger than this are drawn at a lower density */
const MAX_PICTURE_SIDE = 8192
const MAX_PICTURE_PIXELS = 24_000_000

// ─── Context ──────────────────────────────────────────────────

interface ExportContext {
  pres: PptxGenJS
  slide: PptxGenJS.Slide
  frame: SlideFrame
  canvas: StaticCanvas
  /** Output px per design px for pictures */
  pictureScale: number
  rasterizeUncommonFonts: boolean
  report: PPTReport
  /** Image sources already encoded, by URL */
  imageCache: Map<string, Promise<EncodedImage | null>>
}

const lower = (value: unknown) => String(value ?? '').toLowerCase()
const typeOf = (obj: FabricObject) => lower((obj as any).type)
const nameOf = (obj: FabricObject) => {
  const name = (obj as any).name
  return typeof name === 'string' && name.trim() && name !== 'EUCLID-DRAW' ? name.trim().slice(0, 120) : undefined
}

/** Opacity including the groups the object sits in */
const opacityOf = (obj: FabricObject): number => {
  const fn = (obj as any).getObjectOpacity
  return typeof fn === 'function' ? fn.call(obj) : obj.opacity ?? 1
}

const hasVisibleEffects = (obj: FabricObject) =>
  Array.isArray((obj as any).effects) && (obj as any).effects.some((item: any) => item && item.visible !== false)

const isWarpedObject = (obj: FabricObject) => !!warpedBoxSize(obj.width ?? 0, obj.height ?? 0, (obj as any).warp)

const blendsNormally = (obj: FabricObject) => {
  const mode = (obj as any).globalCompositeOperation
  return !mode || mode === 'source-over'
}

/** Things no native PowerPoint object can carry */
const needsPicture = (obj: FabricObject) =>
  !!obj.clipPath || hasVisibleEffects(obj) || isWarpedObject(obj) || !blendsNormally(obj) ||
  !!(obj as any).mask || !!(obj as any).groupMask

// ─── Pictures (the fallback) ─────────────────────────────────

/** How far an object may paint past its box (stroke, shadow, effect layers, glyph overhang), in its own units */
function paintPadding(obj: FabricObject): number {
  const parts = decompose(obj.calcTransformMatrix())
  const minScale = Math.max(1e-3, Math.min(parts.scaleX, parts.scaleY))
  const stroke = obj.stroke && obj.strokeWidth ? (obj.strokeUniform ? obj.strokeWidth / minScale : obj.strokeWidth) : 0
  const shadow = obj.shadow ? Math.abs(obj.shadow.offsetX) + Math.abs(obj.shadow.offsetY) + obj.shadow.blur * 1.5 : 0
  const text = (obj as any).fontSize ? (obj as any).fontSize * 0.35 : 0
  const warped = warpedBoxSize(obj.width ?? 0, obj.height ?? 0, (obj as any).warp)
  const warp = warped ? Math.max(warped.width - (obj.width ?? 0), warped.height - (obj.height ?? 0)) / 2 + Math.max(obj.width ?? 0, obj.height ?? 0) * 0.1 : 0
  return stroke + shadow + effectsPadding((obj as any).effects) + text + warp + 2
}

interface Picture {
  canvas: HTMLCanvasElement
  box: SlideBox
  opaque: boolean
}

/**
 * Draws one object exactly as the canvas does, turned upright, into its own
 * bitmap, and works out where that bitmap goes on the slide (rotated back).
 */
function drawPicture(obj: FabricObject, ctx: ExportContext): Picture | null {
  const matrix = obj.calcTransformMatrix()
  const { angle } = decompose(matrix)
  const theta = (angle * Math.PI) / 180
  const cos = Math.cos(-theta)
  const sin = Math.sin(-theta)
  const center = new Point(matrix[4], matrix[5])
  const pad = paintPadding(obj)
  const halfW = (obj.width ?? 0) / 2 + pad
  const halfH = (obj.height ?? 0) / 2 + pad

  // The padded box's corners in the upright frame, relative to the center
  let minX = Infinity
  let minY = Infinity
  let maxX = -Infinity
  let maxY = -Infinity
  for (const [lx, ly] of [[-halfW, -halfH], [halfW, -halfH], [-halfW, halfH], [halfW, halfH]]) {
    const vx = matrix[0] * lx + matrix[2] * ly
    const vy = matrix[1] * lx + matrix[3] * ly
    const x = vx * cos - vy * sin
    const y = vx * sin + vy * cos
    minX = Math.min(minX, x)
    minY = Math.min(minY, y)
    maxX = Math.max(maxX, x)
    maxY = Math.max(maxY, y)
  }
  if (!(maxX > minX && maxY > minY) || !Number.isFinite(minX + minY + maxX + maxY)) return null

  let scale = ctx.pictureScale
  const side = Math.max(maxX - minX, maxY - minY) * scale
  if (side > MAX_PICTURE_SIDE) scale *= MAX_PICTURE_SIDE / side
  const pixels = (maxX - minX) * (maxY - minY) * scale * scale
  if (pixels > MAX_PICTURE_PIXELS) scale *= Math.sqrt(MAX_PICTURE_PIXELS / pixels)

  const canvas = document.createElement('canvas')
  canvas.width = Math.max(1, Math.ceil((maxX - minX) * scale))
  canvas.height = Math.max(1, Math.ceil((maxY - minY) * scale))
  const context = canvas.getContext('2d')
  if (!context) return null

  // page px → bitmap px: move the center to the origin, turn upright, scale, shift into the bitmap
  context.scale(scale, scale)
  context.translate(-minX, -minY)
  context.rotate(-theta)
  context.translate(-center.x, -center.y)
  const page = ctx.canvas as any
  const skipOffscreen = page.skipOffscreen
  page.skipOffscreen = false
  try {
    obj.render(context)
  } finally {
    page.skipOffscreen = skipOffscreen
  }

  const trimmed = trimTransparent(canvas)
  if (!trimmed) return null
  const rect = {
    minX: minX + trimmed.left / scale,
    minY: minY + trimmed.top / scale,
    maxX: minX + (trimmed.left + trimmed.canvas.width) / scale,
    maxY: minY + (trimmed.top + trimmed.canvas.height) / scale,
  }
  return { canvas: trimmed.canvas, box: placeRotatedRect(center, angle, rect, ctx.frame), opaque: trimmed.opaque }
}

/** Cuts empty margins off a bitmap; null when nothing was drawn */
function trimTransparent(canvas: HTMLCanvasElement): { canvas: HTMLCanvasElement; left: number; top: number; opaque: boolean } | null {
  const context = canvas.getContext('2d')!
  const { width, height } = canvas
  let data: Uint8ClampedArray
  try {
    data = context.getImageData(0, 0, width, height).data
  } catch {
    // A cross-origin image tainted the bitmap: it can't be read back or exported
    throw new Error('An image on the page is from a site that doesn’t allow exporting it')
  }
  let top = height
  let left = width
  let right = -1
  let bottom = -1
  let opaque = true
  for (let y = 0; y < height; y++) {
    const row = y * width * 4
    for (let x = 0; x < width; x++) {
      const alpha = data[row + x * 4 + 3]
      if (alpha === 0) continue
      if (alpha < 255) opaque = false
      if (x < left) left = x
      if (x > right) right = x
      if (y < top) top = y
      if (y > bottom) bottom = y
    }
  }
  if (right < 0) return null
  const w = right - left + 1
  const h = bottom - top + 1
  // Transparent margins also count against "opaque"
  if (w !== width || h !== height) {
    for (let y = top; y <= bottom && opaque; y++) {
      const row = y * width * 4
      for (let x = left; x <= right; x++) {
        if (data[row + x * 4 + 3] < 255) { opaque = false; break }
      }
    }
  }
  if (w === width && h === height) return { canvas, left: 0, top: 0, opaque }
  const out = document.createElement('canvas')
  out.width = w
  out.height = h
  out.getContext('2d')!.drawImage(canvas, left, top, w, h, 0, 0, w, h)
  return { canvas: out, left, top, opaque }
}

/** pptxgenjs wants "image/png;base64,…" */
const toPptData = (dataUrl: string) => dataUrl.replace(/^data:/, '')

function addPicture(obj: FabricObject, ctx: ExportContext): boolean {
  let picture: Picture | null
  try {
    picture = drawPicture(obj, ctx)
  } catch (err) {
    console.warn('PPTX: could not draw an element', err)
    ctx.report.skipped++
    return false
  }
  if (!picture) return true // nothing visible
  const data = picture.opaque
    ? picture.canvas.toDataURL('image/jpeg', 0.92)
    : picture.canvas.toDataURL('image/png')
  ctx.slide.addImage({
    data: toPptData(data),
    x: picture.box.x,
    y: picture.box.y,
    w: picture.box.w,
    h: picture.box.h,
    rotate: picture.box.rotate || undefined,
    objectName: nameOf(obj),
  })
  ctx.report.pictures++
  return true
}

// ─── Shapes ───────────────────────────────────────────────────

const SHAPE_TYPES = new Set(['rect', 'circle', 'ellipse', 'triangle', 'line', 'polygon', 'polyline', 'path'])

function fillOptions(fill: unknown, opacity: number): PptxGenJS.ShapeFillProps {
  const color = parseColor(fill)
  if (!color) return { type: 'none' }
  return { type: 'solid', color: color.hex, transparency: transparencyOf(color.alpha, opacity) }
}

function lineOptions(obj: FabricObject, ctx: ExportContext, opacity: number): PptxGenJS.ShapeLineProps {
  const color = parseColor(obj.stroke)
  const width = obj.strokeWidth ?? 0
  if (!color || !(width > 0)) return { type: 'none' }
  const parts = decompose(obj.calcTransformMatrix())
  const scale = obj.strokeUniform ? 1 : (parts.scaleX + parts.scaleY) / 2
  return {
    type: 'solid',
    color: color.hex,
    transparency: transparencyOf(color.alpha, opacity),
    width: Math.max(0.1, pxToPt(ctx.frame, width * scale)),
    dashType: dashTypeFor(obj.strokeDashArray, width),
  }
}

function shadowOptions(obj: FabricObject, ctx: ExportContext): PptxGenJS.ShadowProps | undefined {
  const shadow = obj.shadow
  if (!shadow) return undefined
  const color = parseColor(shadow.color)
  if (!color) return undefined
  const parts = decompose(obj.calcTransformMatrix())
  const scale = shadow.nonScaling ? 1 : (parts.scaleX + parts.scaleY) / 2
  const offset = Math.hypot(shadow.offsetX, shadow.offsetY) * scale
  return {
    type: 'outer',
    color: color.hex,
    opacity: Math.max(0, Math.min(1, color.alpha)),
    blur: Math.min(100, pxToPt(ctx.frame, shadow.blur * scale)),
    offset: Math.min(200, pxToPt(ctx.frame, offset)),
    angle: offset > 0 ? Math.round(normalize360((Math.atan2(shadow.offsetY, shadow.offsetX) * 180) / Math.PI)) : 0,
  }
}

const normalize360 = (deg: number) => ((deg % 360) + 360) % 360

/** Points of a path / polygon / polyline in its box, in inches, for a custom shape */
function customGeometry(obj: any, box: SlideBox): PptxGenJS.ShapeProps['points'] | null {
  const width = obj.width || 0
  const height = obj.height || 0
  const offset = obj.pathOffset ?? { x: 0, y: 0 }
  const sx = width > 0 ? box.w / width : 0
  const sy = height > 0 ? box.h / height : 0
  const px = (x: number) => Math.max(0, (x - offset.x + width / 2) * sx)
  const py = (y: number) => Math.max(0, (y - offset.y + height / 2) * sy)
  const points: NonNullable<PptxGenJS.ShapeProps['points']> = []

  if (Array.isArray(obj.points) && typeof obj.path === 'undefined') {
    obj.points.forEach((point: { x: number; y: number }, i: number) => points.push({ x: px(point.x), y: py(point.y), ...(i === 0 ? { moveTo: true } : {}) }))
    if (typeOf(obj) === 'polygon') points.push({ close: true })
    return points.length > 1 ? points : null
  }

  if (!Array.isArray(obj.path) || obj.path.length > 4000) return null
  for (const command of obj.path as any[]) {
    switch (command[0]) {
      case 'M': points.push({ x: px(command[1]), y: py(command[2]), moveTo: true }); break
      case 'L': points.push({ x: px(command[1]), y: py(command[2]) }); break
      case 'C': points.push({ x: px(command[5]), y: py(command[6]), curve: { type: 'cubic', x1: px(command[1]), y1: py(command[2]), x2: px(command[3]), y2: py(command[4]) } }); break
      case 'Q': points.push({ x: px(command[3]), y: py(command[4]), curve: { type: 'quadratic', x1: px(command[1]), y1: py(command[2]) } }); break
      case 'Z': case 'z': points.push({ close: true }); break
      default: return null // anything fabric didn't simplify
    }
  }
  return points.length > 1 ? points : null
}

function addNativeShape(obj: FabricObject, ctx: ExportContext): boolean {
  const type = typeOf(obj)
  const any = obj as any
  if (!isSolidPaint(obj.fill) || !isSolidPaint(obj.stroke)) return false
  // A stroke painted under the fill is half hidden; PowerPoint always draws it on top
  if (any.paintFirst === 'stroke' && parseColor(obj.fill) && parseColor(obj.stroke) && (obj.strokeWidth ?? 0) > 0) return false
  if (any.startStyle || any.endStyle) return false // arrowheads are drawn by the editor
  if (hasIndividualCorners(obj)) return false

  const opacity = opacityOf(obj)
  const matrix = obj.calcTransformMatrix()
  const line = lineOptions(obj, ctx, opacity)
  const shadow = shadowOptions(obj, ctx)
  const objectName = nameOf(obj)

  if (type === 'line') {
    const points = any.calcLinePoints?.()
    if (!points) return false
    const start = util.transformPoint(new Point(points.x1, points.y1), matrix)
    const end = util.transformPoint(new Point(points.x2, points.y2), matrix)
    const box = placeLine(start, end, ctx.frame)
    ctx.slide.addShape('line', { ...box, line, shadow, objectName } as any)
    return true
  }

  const local: LocalRect = { x: -(obj.width ?? 0) / 2, y: -(obj.height ?? 0) / 2, width: obj.width ?? 0, height: obj.height ?? 0 }
  const box = placeBox(matrix, local, ctx.frame)
  if (!box) return false
  const base = { ...box, fill: fillOptions(obj.fill, opacity), line, shadow, objectName }

  switch (type) {
    case 'rect': {
      const parts = decompose(matrix)
      const rx = (any.rx ?? 0) * parts.scaleX
      const ry = (any.ry ?? 0) * parts.scaleY
      if (rx > 0.5 || ry > 0.5) {
        if (Math.abs(rx - ry) > Math.max(1, 0.05 * Math.max(rx, ry))) return false
        const radius = Math.min((rx + ry) / 2, (obj.width ?? 0) * parts.scaleX / 2, (obj.height ?? 0) * parts.scaleY / 2)
        ctx.slide.addShape('roundRect', { ...base, rectRadius: radius * ctx.frame.inPerPx } as any)
      } else {
        ctx.slide.addShape('rect', base as any)
      }
      return true
    }
    case 'circle': {
      const sweep = Math.abs((any.endAngle ?? 360) - (any.startAngle ?? 0))
      if (sweep < 359.9) return false // an arc or pie slice
      ctx.slide.addShape('ellipse', base as any)
      return true
    }
    case 'ellipse':
      ctx.slide.addShape('ellipse', base as any)
      return true
    case 'triangle':
      ctx.slide.addShape('triangle', base as any)
      return true
    case 'polygon':
    case 'polyline':
    case 'path': {
      const points = customGeometry(any, box)
      if (!points) return false
      ctx.slide.addShape('custGeom' as any, { ...base, points } as any)
      return true
    }
    default:
      return false
  }
}

// ─── Images ───────────────────────────────────────────────────

interface EncodedImage {
  /** "image/png;base64,…" */
  data: string
  width: number
  height: number
}

const PPT_IMAGE_TYPES = /^image\/(png|jpe?g|gif)$/i

const readAsDataUrl = (blob: Blob) => new Promise<string>((resolve, reject) => {
  const reader = new FileReader()
  reader.onload = () => resolve(String(reader.result))
  reader.onerror = () => reject(reader.error)
  reader.readAsDataURL(blob)
})

/** The image's own file when PowerPoint can show it (PNG, JPEG, GIF); otherwise its pixels as PNG */
async function encodeImageSource(src: string, element: CanvasImageSource & { naturalWidth?: number; naturalHeight?: number; width?: number; height?: number }): Promise<EncodedImage | null> {
  const width = element.naturalWidth || Number(element.width) || 0
  const height = element.naturalHeight || Number(element.height) || 0
  if (!(width > 0 && height > 0)) return null
  const dataType = /^data:(image\/[a-z+.-]+)[;,]/i.exec(src)?.[1]
  if (dataType && PPT_IMAGE_TYPES.test(dataType) && src.includes(';base64,')) return { data: toPptData(src), width, height }
  if (!dataType && src) {
    try {
      const response = await fetch(src)
      if (response.ok) {
        const blob = await response.blob()
        if (PPT_IMAGE_TYPES.test(blob.type)) return { data: toPptData(await readAsDataUrl(blob)), width, height }
      }
    } catch {
      // Not readable directly (CORS, offline): fall back to the loaded pixels
    }
  }
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  canvas.getContext('2d')!.drawImage(element, 0, 0, width, height)
  try {
    return { data: toPptData(canvas.toDataURL('image/png')), width, height }
  } catch {
    return null // tainted: the caller falls back to a picture of the element
  }
}

async function addNativeImage(obj: FabricObject, ctx: ExportContext): Promise<boolean> {
  const any = obj as any
  if (typeOf(obj) !== 'image') return false
  if (any.filters?.length || any.resizeFilter || any.__isCropping) return false
  if ((any.rx ?? 0) > 0 || (any.ry ?? 0) > 0 || hasIndividualCorners(obj)) return false
  if ((obj.strokeWidth ?? 0) > 0 && parseColor(obj.stroke)) return false
  const element = any._originalElement ?? any._element
  if (!element || any._element !== element) return false
  const src: string = typeof any.getSrc === 'function' ? any.getSrc() : any.src
  if (!src) return false

  let encoded = ctx.imageCache.get(src)
  if (!encoded) {
    encoded = encodeImageSource(src, element)
    ctx.imageCache.set(src, encoded)
  }
  const image = await encoded
  if (!image) return false

  // The visible part of the image: its crop window in source pixels
  const cropX = any.cropX || 0
  const cropY = any.cropY || 0
  const width = obj.width ?? image.width
  const height = obj.height ?? image.height
  if (cropX + width > image.width + 1 || cropY + height > image.height + 1) return false

  const matrix = obj.calcTransformMatrix()
  const box = placeBox(matrix, { x: -width / 2, y: -height / 2, width, height }, ctx.frame)
  if (!box) return false
  const inPerSourceX = box.w / Math.max(1e-6, width)
  const inPerSourceY = box.h / Math.max(1e-6, height)
  const cropped = cropX > 0.5 || cropY > 0.5 || width < image.width - 0.5 || height < image.height - 0.5
  const opacity = opacityOf(obj)

  ctx.slide.addImage({
    data: image.data,
    x: box.x,
    y: box.y,
    w: cropped ? image.width * inPerSourceX : box.w,
    h: cropped ? image.height * inPerSourceY : box.h,
    ...(cropped ? { sizing: { type: 'crop', x: cropX * inPerSourceX, y: cropY * inPerSourceY, w: box.w, h: box.h } } : {}),
    rotate: box.rotate || undefined,
    flipV: box.flipV || undefined,
    transparency: opacity < 1 ? transparencyOf(1, opacity) : undefined,
    shadow: shadowOptions(obj, ctx),
    objectName: nameOf(obj),
  } as any)
  return true
}

// ─── Text ─────────────────────────────────────────────────────

const TEXT_TYPES = new Set(['textbox', 'i-text', 'itext', 'text'])

interface LineInfo {
  index: number
  paragraph: number
  /** First line of its paragraph */
  first: boolean
  column: number
  /** Left of the line's column, from the text's left edge */
  columnX: number
  /** Top of the line, object coordinates */
  top: number
  /** Distance to the next line */
  advance: number
  /** Height of the line's glyphs */
  glyph: number
}

function textLines(obj: any): LineInfo[] {
  const layout: any[] | undefined = obj.__lineLayout
  const textTop: number = typeof obj._textTop === 'function' ? obj._textTop() : obj._getTopOffset()
  const lines: LineInfo[] = []
  let stacked = 0
  const count = obj._textLines?.length ?? 0
  for (let i = 0; i < count; i++) {
    const height: number = obj.getHeightOfLine(i)
    const box = layout?.[i]
    const paragraph = box?.paragraph ?? obj._styleMap?.[i]?.line ?? i
    lines.push({
      index: i,
      paragraph,
      first: box?.first ?? (i === 0 || (obj._styleMap?.[i - 1]?.line ?? i - 1) !== paragraph),
      column: box?.column ?? 0,
      columnX: box?.x ?? 0,
      top: box ? textTop + box.top : textTop + stacked,
      advance: box?.advance ?? height,
      glyph: box?.glyph ?? height / (obj.lineHeight || 1),
    })
    stacked += height
  }
  return lines
}

/** Every font family the text uses */
function textFamilies(obj: any): string[] {
  const families = new Set<string>([obj.fontFamily])
  const count = obj._textLines?.length ?? 0
  for (let i = 0; i < count; i++) {
    for (let j = 0; j < obj._textLines[i].length; j++) {
      const family = obj.getStyleDeclaration?.(i, j)?.fontFamily
      if (family) families.add(family)
    }
  }
  return [...families].filter(Boolean)
}

/** Whether a text object can go out as native PowerPoint text */
function canBeNativeText(obj: any, ctx: ExportContext): boolean {
  if (obj.path || obj.direction === 'rtl') return false
  const parts = decompose(obj.calcTransformMatrix())
  if (parts.flipped || Math.abs(parts.skewX) > 0.05) return false
  if (Math.abs(parts.scaleX - parts.scaleY) > 0.02 * Math.max(parts.scaleX, parts.scaleY)) return false
  if (!isSolidPaint(obj.fill) || !isSolidPaint(obj.stroke)) return false
  if (obj.paintFirst === 'stroke' && (obj.strokeWidth ?? 0) > 0 && parseColor(obj.stroke)) return false
  const styles: ParagraphStyle[] = Object.values(obj.paragraphStyles ?? {})
  if (styles.some((style) => !style.list && ((style.indent ?? 0) > 0 || (style.firstLine ?? 0) !== 0))) return false
  const count = obj._textLines?.length ?? 0
  for (let i = 0; i < count; i++) {
    for (let j = 0; j < obj._textLines[i].length; j++) {
      const style = obj.getStyleDeclaration?.(i, j)
      if (!style) continue
      if (!isSolidPaint(style.fill) || !isSolidPaint(style.stroke) || style.overline) return false
    }
  }
  if (obj.overline) return false
  if (ctx.rasterizeUncommonFonts && textFamilies(obj).some((family) => !isSystemFont(family))) return false
  return true
}

type TextRun = PptxGenJS.TextProps

/** PowerPoint run formatting for one character */
function runFormat(obj: any, line: number, char: number, ctx: ExportContext, scale: number, opacity: number) {
  const style = obj.getCompleteStyleDeclaration(line, char)
  const extra = obj.getStyleDeclaration?.(line, char) ?? {}
  const fontSize = pxToPt(ctx.frame, (style.fontSize ?? obj.fontSize) * scale)
  const fill = parseColor(style.fill)
  const stroke = parseColor(style.stroke)
  const strokeWidth = style.strokeWidth ?? obj.strokeWidth ?? 0
  const highlight = parseColor(style.textBackgroundColor)
  const weight = style.fontWeight ?? obj.fontWeight
  const format: Record<string, unknown> = {
    fontFace: fontFaceFor(style.fontFamily ?? obj.fontFamily),
    fontSize: Math.max(1, Math.round(fontSize * 100) / 100),
    bold: weight === 'bold' || Number(weight) >= 600,
    italic: style.fontStyle === 'italic' || style.fontStyle === 'oblique',
  }
  if (fill) {
    format.color = fill.hex
    const transparency = transparencyOf(fill.alpha, opacity)
    if (transparency) format.transparency = transparency
  } else {
    format.transparency = 100
  }
  if (style.underline) format.underline = { style: 'sng' }
  if (style.linethrough) format.strike = 'sngStrike'
  if (stroke && strokeWidth > 0) format.outline = { color: stroke.hex, size: Math.max(0.1, pxToPt(ctx.frame, strokeWidth * scale)) }
  if (highlight) format.highlight = highlight.hex
  const charSpacing = style.charSpacing ?? obj.charSpacing ?? 0
  if (charSpacing) format.charSpacing = Math.round((charSpacing / 1000) * fontSize * 100) / 100
  const deltaY = style.deltaY ?? 0
  if (deltaY < -0.5) format.superscript = true
  else if (deltaY > 0.5) format.subscript = true
  if (typeof extra.link === 'string' && /^(https?:|mailto:|tel:)/i.test(extra.link)) format.hyperlink = { url: extra.link }
  return format
}

const ALIGN: Record<string, 'left' | 'center' | 'right' | 'justify'> = {
  left: 'left', center: 'center', right: 'right', justify: 'justify', 'justify-left': 'justify', 'justify-center': 'justify', 'justify-right': 'justify',
}

/** Paragraph formatting shared by every run of a paragraph */
function paragraphFormat(obj: any, line: LineInfo, ctx: ExportContext, scale: number) {
  const style: ParagraphStyle = obj.paragraphStyles?.[line.paragraph] ?? {}
  return {
    align: ALIGN[style.align ?? obj.textAlign] ?? 'left',
    lineSpacing: Math.max(1, Math.round(pxToPt(ctx.frame, line.advance * scale) * 100) / 100),
    paraSpaceBefore: style.spaceBefore ? pxToPt(ctx.frame, style.spaceBefore * scale) : undefined,
    paraSpaceAfter: style.spaceAfter ? pxToPt(ctx.frame, style.spaceAfter * scale) : undefined,
  }
}

function bulletFormat(obj: any, line: LineInfo, ctx: ExportContext, scale: number, startAt: number) {
  const list = (obj.paragraphStyles?.[line.paragraph] as ParagraphStyle | undefined)?.list
  if (!list) return {}
  const step = typeof obj.listStep === 'function' ? obj.listStep() : obj.fontSize * 1.6
  const indent = pxToPt(ctx.frame, step * scale)
  const style = resolveListStyle(list)
  const level = Math.max(0, list.level)
  return {
    bullet: list.type === 'number'
      ? { type: 'number', style: NUMBER_SCHEMES[style] ?? 'arabicPeriod', startAt, indent }
      : { characterCode: bulletCode(style), indent },
    indentLevel: level || undefined,
  }
}

/** For numbered lists: the number each list paragraph starts its run at */
function numberStarts(obj: any): Map<number, number> {
  const starts = new Map<number, number>()
  const styles: Record<number, ParagraphStyle> = obj.paragraphStyles ?? {}
  const count = obj._unwrappedTextLines?.length ?? obj._textLines?.length ?? 0
  const counters: number[] = []
  for (let p = 0; p < count; p++) {
    const list = styles[p]?.list
    if (!list || list.type !== 'number') { counters.length = 0; continue }
    const level = Math.max(0, list.level)
    counters.length = level + 1
    counters[level] = (counters[level] ?? 0) + 1
    starts.set(p, counters[level])
  }
  return starts
}

function addNativeText(obj: FabricObject, ctx: ExportContext): boolean {
  const any = obj as any
  if (!canBeNativeText(any, ctx)) return false
  const matrix = obj.calcTransformMatrix()
  const parts = decompose(matrix)
  const scale = parts.scaleY
  const opacity = opacityOf(obj)
  const lines = textLines(any)
  if (!lines.length) return true
  const starts = numberStarts(any)
  const width = obj.width ?? 0
  const leftEdge = -width / 2
  const columnWidth = typeof any._columnWidth === 'function' && any.__lineLayout ? any._columnWidth() : width
  const shadow = shadowOptions(obj, ctx)

  // The text box's own background spans the whole object, under every column
  const background = parseColor(any.backgroundColor)
  if (background) {
    const box = placeBox(matrix, { x: leftEdge, y: -(obj.height ?? 0) / 2, width, height: obj.height ?? 0 }, ctx.frame)
    if (box) ctx.slide.addShape('rect', { ...box, fill: { type: 'solid', color: background.hex, transparency: transparencyOf(background.alpha, opacity) }, line: { type: 'none' } } as any)
  }

  const columns = new Map<number, LineInfo[]>()
  for (const line of lines) {
    if (!columns.has(line.column)) columns.set(line.column, [])
    columns.get(line.column)!.push(line)
  }

  for (const columnLines of columns.values()) {
    const runs: TextRun[] = []
    columnLines.forEach((line, k) => {
      const startsParagraph = k === 0 || line.first
      const paragraph = { ...paragraphFormat(any, line, ctx, scale), ...(line.first ? {} : { paraSpaceBefore: undefined }) }
      const graphemes: string[] = any._textLines[line.index] ?? []
      const lineRuns: TextRun[] = []
      let text = ''
      let format: Record<string, unknown> | null = null
      let key = ''
      const flush = () => {
        if (format && text) lineRuns.push({ text, options: { ...format, ...paragraph } as any })
        text = ''
      }
      graphemes.forEach((grapheme, j) => {
        const next = runFormat(any, line.index, j, ctx, scale, opacity)
        const nextKey = JSON.stringify(next)
        if (nextKey !== key) { flush(); format = next; key = nextKey }
        text += grapheme
      })
      flush()
      if (!lineRuns.length) {
        // An empty line still takes its height
        lineRuns.push({ text: ' ', options: { ...runFormat(any, line.index, 0, ctx, scale, opacity), ...paragraph } as any })
      }
      const first = lineRuns[0].options as any
      if (startsParagraph) {
        if (line.first) Object.assign(first, bulletFormat(any, line, ctx, scale, starts.get(line.paragraph) ?? 1))
        if (runs.length) (runs[runs.length - 1].options as any).breakLine = true
      } else {
        first.softBreakBefore = true
      }
      runs.push(...lineRuns)
    })

    // The box: the column, from its first line's top to its last line's bottom
    const firstLine = columnLines[0]
    const lastLine = columnLines[columnLines.length - 1]
    const shift = baselineShift(firstLine.glyph, firstLine.advance)
    const top = firstLine.top + shift
    const height = Math.max(lastLine.top + Math.max(lastLine.advance, lastLine.glyph) - firstLine.top, firstLine.glyph)
    // A little extra width so PowerPoint's own measuring doesn't wrap a line the canvas kept whole
    const extra = Math.max(4, columnWidth * 0.04)
    const align = ALIGN[any.textAlign] ?? 'left'
    const left = leftEdge + firstLine.columnX - (align === 'right' ? extra : align === 'center' ? extra / 2 : 0)
    const box = placeBox(matrix, { x: left, y: top, width: columnWidth + extra, height }, ctx.frame)
    if (!box) return false
    ctx.slide.addText(runs, {
      x: box.x,
      y: box.y,
      w: box.w,
      h: box.h,
      rotate: box.rotate || undefined,
      margin: [0, 0, 0, 0],
      valign: 'top',
      wrap: true,
      fit: 'none',
      isTextBox: true,
      shadow,
      objectName: nameOf(obj),
    } as any)
  }
  return true
}

// ─── Dispatch ─────────────────────────────────────────────────

async function addObject(obj: FabricObject, ctx: ExportContext): Promise<void> {
  if (!obj.visible || (obj as any).showInExport === false || !(opacityOf(obj) > 0)) return
  const type = typeOf(obj)
  try {
    if (type === 'group') {
      const plain = !needsPicture(obj) && !obj.shadow && Math.abs(decompose(obj.calcTransformMatrix()).skewX) < 0.05
      if (plain) {
        for (const child of (obj as any).getObjects() as FabricObject[]) await addObject(child, ctx)
        return
      }
    } else if (!needsPicture(obj)) {
      let done = false
      if (TEXT_TYPES.has(type)) done = addNativeText(obj, ctx)
      else if (SHAPE_TYPES.has(type)) done = addNativeShape(obj, ctx)
      else if (type === 'image') done = await addNativeImage(obj, ctx)
      if (done) {
        ctx.report.native++
        return
      }
    }
  } catch (err) {
    console.warn(`PPTX: exporting a ${type} as a picture instead`, err)
  }
  addPicture(obj, ctx)
}

/** The page's own background: a color behind the slide, or a picture of it */
function addBackground(artboard: FabricObject | undefined, ctx: ExportContext) {
  const { frame, slide } = ctx
  const fill = artboard?.fill
  const color = typeof fill === 'string' ? parseColor(fill) : null
  const solid = !artboard || (typeof fill === 'string' && !hasVisibleEffects(artboard) && !artboard.shadow)
  if (solid) {
    const hex = color?.hex ?? 'FFFFFF'
    if (frame.fills) {
      slide.background = { color: hex, ...(color && color.alpha < 1 ? { transparency: transparencyOf(color.alpha) } : {}) }
    } else {
      slide.background = { color: 'FFFFFF' }
      slide.addShape('rect', {
        x: frame.offsetX, y: frame.offsetY, w: frame.area.width * frame.inPerPx, h: frame.area.height * frame.inPerPx,
        fill: { type: 'solid', color: hex, transparency: color ? transparencyOf(color.alpha) : 0 }, line: { type: 'none' },
      } as any)
    }
    return
  }

  // Gradients, patterns, background images: a picture of the artboard, cut to the page
  const { area } = frame
  const scale = Math.min(ctx.pictureScale, MAX_PICTURE_SIDE / Math.max(area.width, area.height))
  const canvas = document.createElement('canvas')
  canvas.width = Math.max(1, Math.round(area.width * scale))
  canvas.height = Math.max(1, Math.round(area.height * scale))
  const context = canvas.getContext('2d')!
  context.fillStyle = '#ffffff'
  context.fillRect(0, 0, canvas.width, canvas.height)
  context.scale(scale, scale)
  context.translate(-area.left, -area.top)
  artboard!.render(context)
  const data = toPptData(canvas.toDataURL('image/jpeg', 0.92))
  if (frame.fills) {
    slide.background = { data }
  } else {
    slide.addImage({ data, x: frame.offsetX, y: frame.offsetY, w: area.width * frame.inPerPx, h: area.height * frame.inPerPx })
  }
}

async function addPage(template: Template, ctx: Omit<ExportContext, 'slide' | 'frame' | 'canvas'>, slideSize: { width: number; height: number }, fieldContext: FieldContext) {
  const area = pageArea(template, 'trim')
  const frame = frameFor(area, slideSize)
  const slide = ctx.pres.addSlide()
  await withPageCanvas(template, {
    area,
    scale: ctx.pictureScale,
    background: 'page',
    fieldContext,
    virtual: true,
  }, async (canvas) => {
    const pageCtx: ExportContext = { ...ctx, slide, frame, canvas }
    const objects = canvas.getObjects()
    const artboard = objects.find((obj) => (obj as any).id === WorkSpaceDrawType)
    addBackground(artboard, pageCtx)
    for (const obj of objects) {
      if (obj === artboard) continue
      await addObject(obj, pageCtx)
    }
  })
}

/** Repairs pptxgenjs's slide XML (see keepFirstParagraphProperties) */
async function fixSlides(buffer: ArrayBuffer): Promise<ArrayBuffer> {
  const { default: JSZip } = await import('jszip')
  const zip = await JSZip.loadAsync(buffer)
  const slides = Object.keys(zip.files).filter((name) => /^ppt\/slides\/slide\d+\.xml$/.test(name))
  await Promise.all(slides.map(async (name) => {
    const xml = await zip.file(name)!.async('string')
    zip.file(name, keepFirstParagraphProperties(xml))
  }))
  return zip.generateAsync({ type: 'arraybuffer', compression: 'DEFLATE', mimeType: PPTX_MIME_TYPE })
}

/** Lets the browser paint (the progress bar) between slides */
const nextFrame = () => new Promise<void>((resolve) => setTimeout(resolve, 0))

/**
 * Main entry point: Convert Euclid templates to a PPTX file
 *
 * @param templates - Euclid templates (each becomes a slide)
 * @param options  - Export options
 * @param report   - Filled with what the export produced
 * @returns The generated PPTX file as an ArrayBuffer
 */
export async function exportToPPTX(
  templates: Template[],
  options: PPTOptions = {},
  report: PPTReport = { slides: 0, native: 0, pictures: 0, skipped: 0 },
): Promise<ArrayBuffer> {
  const opts = { ...DEFAULT_OPTIONS, ...options }
  if (!templates || templates.length === 0) {
    throw new Error('No templates to export')
  }

  const pres = new PptxGenJS()
  pres.author = opts.author || 'Euclid'
  pres.company = 'Euclid'
  pres.title = opts.fileName || 'Euclid Presentation'

  // One slide size for the deck: the first page's, at 96 px per inch
  const slideSize = slideSizeFor(pageArea(templates[0], 'trim'))
  pres.defineLayout({ name: 'EUCLID', width: slideSize.width, height: slideSize.height })
  pres.layout = 'EUCLID'

  await preloadTemplateFonts(templates)

  const ctx = {
    pres,
    pictureScale: Math.max(1, (opts.rasterizeDPI || 192) / 96),
    rasterizeUncommonFonts: opts.rasterizeUncommonFonts ?? true,
    report,
    imageCache: new Map<string, Promise<EncodedImage | null>>(),
  }

  const total = templates.length
  for (let i = 0; i < total; i++) {
    await addPage(templates[i], ctx, slideSize, {
      title: opts.fieldContext?.title ?? '',
      now: opts.fieldContext?.now,
      pageNumber: opts.fieldContext?.pageNumbers?.[i] ?? i + 1,
      pageCount: opts.fieldContext?.pageCount ?? total,
    })
    report.slides++
    opts.onProgress?.(Math.round(((i + 1) / total) * 95))
    await nextFrame()
  }

  const buffer = await pres.write({ outputType: 'arraybuffer' }) as ArrayBuffer
  const fixed = await fixSlides(buffer)
  opts.onProgress?.(100)
  return fixed
}

/**
 * Generate a PPTX and return it as a Blob suitable for file-saving
 */
export async function exportToPPTXBlob(
  templates: Template[],
  options: PPTOptions = {},
  report?: PPTReport,
): Promise<Blob> {
  const buffer = await exportToPPTX(templates, options, report)
  return new Blob([buffer], { type: PPTX_MIME_TYPE })
}
