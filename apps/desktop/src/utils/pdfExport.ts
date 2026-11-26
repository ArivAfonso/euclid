/**
 * PDF Export Engine
 *
 * Turns Euclid pages into a PDF with jsPDF. Each page is drawn as one
 * full-page image straight from its saved data (see utils/export/renderPage),
 * so the PDF looks exactly like the canvas, whatever fonts and effects the
 * design uses. On top of the image go:
 *
 * - an invisible text layer, line by line, so the PDF's text can be searched,
 *   selected and copied (the way scanned documents carry OCR text);
 * - the text's hyperlinks, kept clickable.
 *
 * Standard PDFs are sized for screens: 96 design px per inch. Print PDFs use
 * the editor's mm (300 design px per inch, like the print dialog), so pages come
 * out at their real size, and can keep the bleed and carry crop marks at the
 * trim line.
 */

import { jsPDF } from 'jspdf'
import { Point, util } from 'fabric'
import type { FabricObject, StaticCanvas, TMat2D } from 'fabric'
import type { Template } from '@/types/canvas'
import type { FieldContext } from '@/extension/text/textFields'
import { richTextboxesIn } from '@/extension/text/textInteractions'
import { CROP_MARK_SPACE_MM, cropMarkLines, type Box } from '@/utils/print/printLayout'
import { clampScale, type Area, type BleedMode, type PdfCompression, type PdfKind } from '@/utils/export/exportOptions'
import { pageArea, preloadTemplateFonts, withPageBitmap } from '@/utils/export/renderPage'
import { flattenCanvas, grayscaleCanvas } from '@/utils/export/encodeImage'

// ─── Types ────────────────────────────────────────────────────

export interface PDFMetadata {
  title?: string
  author?: string
  subject?: string
  keywords?: string
}

export interface PDFOptions {
  /** Output filename (without extension) */
  fileName?: string
  /** Resolution of the page images, in dots per inch of the printed page */
  rasterizeDPI?: number
  /** Callback for progress updates (0-100) */
  onProgress?: (percent: number) => void
  /** For text fields: the project name, the first exported page's number and the project's page count */
  fieldContext?: Omit<FieldContext, 'pageNumber' | 'pageCount'> & {
    firstPageNumber?: number
    /** Each exported page's own number, for ranges with gaps ("2, 5") */
    pageNumbers?: number[]
    pageCount?: number
  }
  /** Standard (screen sizes, the default) or print (real mm sizes) */
  kind?: PdfKind
  /** How page images are stored: lossless PNG (default) or smaller JPEG */
  compression?: PdfCompression
  /** 0–1, for JPEG */
  jpegQuality?: number
  grayscale?: boolean
  /** The page's own background; off prints the design on plain white */
  background?: boolean
  /** Keep the bleed (default) or cut pages to the trim line */
  bleed?: BleedMode
  /** Trim marks at the page corners, with room around the page for them */
  cropMarks?: boolean
  /** An invisible copy of the text over each page, so it can be searched and copied (default on) */
  searchableText?: boolean
  metadata?: PDFMetadata
  /** Asked for when the PDF is opened */
  password?: string
}

const DEFAULT_OPTIONS: PDFOptions = {
  fileName: 'euclid-document',
  rasterizeDPI: 150,
  kind: 'standard',
  compression: 'png',
  jpegQuality: 0.9,
  background: true,
  bleed: 'include',
  searchableText: true,
}

/** Design px per inch of the PDF page */
const PX_PER_INCH: Record<PdfKind, number> = { standard: 96, print: 300 }
const MM_PER_INCH = 25.4
const PT_PER_MM = 72 / MM_PER_INCH
/** PDF readers refuse pages past 200 inches a side (14400 pt) */
export const MAX_PAGE_MM = 200 * MM_PER_INCH

/** fabric's text metrics: a line's glyph box is 1.13 em tall, the baseline 0.222 of it above its bottom */
const FONT_SIZE_MULT = 1.13
const FONT_SIZE_FRACTION = 0.222

/** A hyperlink area on a page, in mm from the page's top-left */
interface PageLink {
  url: string
  x: number
  y: number
  width: number
  height: number
}

/** One line of text for the invisible layer, in mm from the page's top-left */
export interface PageTextLine {
  text: string
  /** Start of the baseline */
  x: number
  y: number
  /** Clockwise, in degrees */
  angle: number
  /** Font size in pt */
  size: number
  /** Width the line covers on the page, in mm */
  width: number
}

interface RenderedPage {
  image: Uint8Array
  links: PageLink[]
  text: PageTextLine[]
}

/** Maps design px (relative to the exported area) to mm on the PDF page */
interface PageMapping {
  /** mm per design px */
  scale: number
  /** mm of space around the image (crop marks) */
  offset: number
}

// ─── Geometry ─────────────────────────────────────────────────

const transform = (matrix: TMat2D, x: number, y: number) => util.transformPoint(new Point(x, y), matrix)

/** Hyperlink boxes of the page's text, in design px relative to `area` */
function collectLinks(canvas: StaticCanvas, area: Area): { url: string; box: Box }[] {
  const links: { url: string; box: Box }[] = []
  for (const textbox of richTextboxesIn(canvas.getObjects())) {
    if (!textbox.visible) continue
    const matrix = textbox.calcTransformMatrix()
    for (const rect of textbox.getLinkRects()) {
      const corners = [
        transform(matrix, rect.left, rect.top),
        transform(matrix, rect.left + rect.width, rect.top),
        transform(matrix, rect.left, rect.top + rect.height),
        transform(matrix, rect.left + rect.width, rect.top + rect.height),
      ]
      const xs = corners.map((p) => p.x)
      const ys = corners.map((p) => p.y)
      links.push({
        url: rect.url,
        box: {
          x: Math.min(...xs) - area.left,
          y: Math.min(...ys) - area.top,
          width: Math.max(...xs) - Math.min(...xs),
          height: Math.max(...ys) - Math.min(...ys),
        },
      })
    }
  }
  return links
}

const TEXT_TYPES = new Set(['text', 'i-text', 'itext', 'textbox'])

/** Plain text objects on the page (inside groups too), in drawing order */
function textObjectsIn(objects: FabricObject[], out: FabricObject[] = []): FabricObject[] {
  for (const object of objects) {
    if (!object.visible || (object as any).showInExport === false) continue
    if (TEXT_TYPES.has(String((object as any).type).toLowerCase())) out.push(object)
    const children = (object as any).getObjects?.() as FabricObject[] | undefined
    if (children?.length) textObjectsIn(children, out)
  }
  return out
}

/**
 * Where each line of a text object sits, in the object's own (unscaled)
 * coordinates: the start of its baseline, its width and its em size. Follows
 * the editor's rich layout (columns, indents, paragraph spacing) when the
 * text box has one.
 */
export function textLineGeometry(textbox: any): { text: string; left: number; baseline: number; width: number; em: number }[] {
  const lines: string[] = textbox.textLines ?? []
  const layout: { top: number; glyph: number }[] | undefined = textbox.__lineLayout
  const textTop: number = typeof textbox._textTop === 'function' ? textbox._textTop() : textbox._getTopOffset()
  const leftEdge: number = textbox._getLeftOffset()
  const out: { text: string; left: number; baseline: number; width: number; em: number }[] = []
  let stacked = 0
  for (let i = 0; i < lines.length; i++) {
    const height: number = textbox.getHeightOfLine(i)
    const glyph = layout?.[i]?.glyph ?? height / (textbox.lineHeight || 1)
    const top = layout?.[i] ? textTop + layout[i].top : textTop + stacked
    stacked += height
    const text = lines[i]
    if (!text || !text.trim()) continue
    out.push({
      text,
      left: leftEdge + textbox._getLineLeftOffset(i),
      baseline: top + glyph * (1 - FONT_SIZE_FRACTION),
      width: textbox.getLineWidth(i),
      em: glyph / FONT_SIZE_MULT,
    })
  }
  return out
}

/** What the standard PDF fonts can encode (Latin-1 and the Windows-1252 extras); the rest is dropped */
const WIN_ANSI_EXTRAS = new Set('€‚ƒ„…†‡ˆ‰Š‹ŒŽ‘’“”•–—˜™š›œžŸ')
export const toWinAnsi = (text: string): string =>
  [...text].filter((char) => char.charCodeAt(0) <= 0xff || WIN_ANSI_EXTRAS.has(char)).join('')

/** The page's text lines, in mm on the PDF page */
function collectText(canvas: StaticCanvas, area: Area, map: PageMapping): PageTextLine[] {
  const out: PageTextLine[] = []
  for (const object of textObjectsIn(canvas.getObjects())) {
    try {
      const matrix = object.calcTransformMatrix()
      const { angle, scaleX, scaleY, skewX } = util.qrDecompose(matrix)
      // Mirrored or skewed text can't be matched by a plain text run
      if (scaleX <= 0 || scaleY <= 0 || Math.abs(skewX) > 0.01) continue
      for (const line of textLineGeometry(object)) {
        const text = toWinAnsi(line.text).replace(/\s+$/, '')
        if (!text.trim()) continue
        const start = transform(matrix, line.left, line.baseline)
        out.push({
          text,
          x: map.offset + (start.x - area.left) * map.scale,
          y: map.offset + (start.y - area.top) * map.scale,
          angle,
          size: line.em * scaleY * map.scale * PT_PER_MM,
          width: line.width * scaleX * map.scale,
        })
      }
    } catch (err) {
      console.warn('PDF: skipped the text layer of an object', err)
    }
  }
  return out
}

const canvasBytes = (canvas: HTMLCanvasElement, mime: string, quality?: number) =>
  new Promise<Uint8Array>((resolve, reject) => {
    canvas.toBlob(async (blob) => {
      if (!blob) return reject(new Error('The page image could not be encoded'))
      resolve(new Uint8Array(await blob.arrayBuffer()))
    }, mime, quality)
  })

/** Lets the browser paint (the progress bar) between pages */
const nextFrame = () => new Promise<void>((resolve) => setTimeout(resolve, 0))

// ─── One page ─────────────────────────────────────────────────

async function renderPage(
  template: Template,
  area: Area,
  opts: PDFOptions,
  map: PageMapping,
  fieldContext: FieldContext,
): Promise<RenderedPage | null> {
  try {
    const pxPerInch = PX_PER_INCH[opts.kind ?? 'standard']
    const scale = clampScale(area, (opts.rasterizeDPI || 150) / pxPerInch)
    return await withPageBitmap(template, {
      area,
      scale,
      // No background prints the design on white, like the print dialog
      background: opts.background === false ? 'color' : 'page',
      backgroundColor: '#ffffff',
      fieldContext,
    }, async (bitmap, canvas) => {
      if (opts.grayscale) grayscaleCanvas(bitmap)
      const jpeg = opts.compression === 'jpeg'
      if (jpeg) flattenCanvas(bitmap, '#ffffff')
      const image = await canvasBytes(bitmap, jpeg ? 'image/jpeg' : 'image/png', jpeg ? opts.jpegQuality : undefined)
      const links = collectLinks(canvas, area).map(({ url, box }) => ({
        url,
        x: map.offset + box.x * map.scale,
        y: map.offset + box.y * map.scale,
        width: box.width * map.scale,
        height: box.height * map.scale,
      }))
      const text = opts.searchableText === false ? [] : collectText(canvas, area, map)
      return { image, links, text }
    })
  } catch (err) {
    console.warn('Failed to render a page for PDF:', err)
    return null
  }
}

/** Writes the page's text as invisible runs stretched over where the visible text is */
function addTextLayer(doc: jsPDF, lines: PageTextLine[]) {
  if (!lines.length) return
  doc.setFont('helvetica', 'normal')
  for (const line of lines) {
    if (!(line.size > 0.5) || !(line.width > 0)) continue
    doc.setFontSize(line.size)
    const natural = doc.getTextWidth(line.text)
    if (!(natural > 0)) continue
    doc.text(line.text, line.x, line.y, {
      baseline: 'alphabetic',
      renderingMode: 'invisible',
      horizontalScale: line.width / natural,
      ...(Math.abs(line.angle) > 0.01 ? { angle: line.angle, rotationDirection: 0 } : {}),
    } as any)
  }
}

// ─── Main Export Function ─────────────────────────────────────

/**
 * Convert Euclid templates to a PDF Blob.
 *
 * @param templates - Array of Euclid templates (each becomes a page)
 * @param options   - Export options
 * @returns The generated PDF file as a Blob
 */
export async function exportToPDF(
  templates: Template[],
  options: PDFOptions = {}
): Promise<Blob> {
  const opts: PDFOptions = { ...DEFAULT_OPTIONS, ...options }

  if (!templates || templates.length === 0) {
    throw new Error('No templates to export')
  }

  const pxPerInch = PX_PER_INCH[opts.kind ?? 'standard']
  const margin = opts.cropMarks ? CROP_MARK_SPACE_MM : 0

  // Each page keeps its own size: the image (artboard or trim box) plus room for crop marks
  const pages = templates.map((template) => {
    const area = pageArea(template, opts.bleed ?? 'include')
    const trim = pageArea(template, 'trim')
    // Very large designs are scaled down to the biggest page PDF readers open
    const naturalScale = MM_PER_INCH / pxPerInch
    const fit = Math.min(1, (MAX_PAGE_MM - 2 * margin) / (Math.max(area.width, area.height) * naturalScale))
    const map: PageMapping = { scale: naturalScale * fit, offset: margin }
    return {
      template,
      area,
      map,
      width: area.width * map.scale + 2 * margin,
      height: area.height * map.scale + 2 * margin,
      // Where the page gets cut, for the crop marks
      trim: {
        x: margin + (trim.left - area.left) * map.scale,
        y: margin + (trim.top - area.top) * map.scale,
        width: trim.width * map.scale,
        height: trim.height * map.scale,
      },
    }
  })

  const orientation = (page: { width: number; height: number }) => (page.width >= page.height ? 'landscape' : 'portrait')
  const doc = new jsPDF({
    unit: 'mm',
    format: [pages[0].width, pages[0].height],
    orientation: orientation(pages[0]),
    compress: true,
    ...(opts.password
      ? { encryption: { userPassword: opts.password, ownerPassword: opts.password, userPermissions: ['print', 'copy', 'modify', 'annot-forms'] } }
      : {}),
  })

  const meta = opts.metadata ?? {}
  doc.setProperties({
    title: meta.title || opts.fileName || '',
    author: meta.author || '',
    subject: meta.subject || '',
    keywords: meta.keywords || '',
    creator: 'Euclid',
  })

  await preloadTemplateFonts(templates)

  const total = pages.length
  let failed = 0
  for (let i = 0; i < total; i++) {
    const page = pages[i]
    if (i > 0) doc.addPage([page.width, page.height], orientation(page))

    const rendered = await renderPage(page.template, page.area, opts, page.map, {
      title: opts.fieldContext?.title ?? '',
      now: opts.fieldContext?.now,
      pageNumber: opts.fieldContext?.pageNumbers?.[i] ?? (opts.fieldContext?.firstPageNumber ?? 1) + i,
      pageCount: opts.fieldContext?.pageCount ?? total,
    })

    const imageWidth = page.width - 2 * margin
    const imageHeight = page.height - 2 * margin
    if (rendered) {
      const jpeg = opts.compression === 'jpeg'
      doc.addImage(rendered.image, jpeg ? 'JPEG' : 'PNG', margin, margin, imageWidth, imageHeight, undefined, jpeg ? 'NONE' : 'FAST')
      addTextLayer(doc, rendered.text)
      for (const link of rendered.links) {
        doc.link(link.x, link.y, link.width, link.height, { url: link.url })
      }
    } else {
      failed++
      // Fallback: draw a placeholder
      doc.setFillColor(240, 240, 240)
      doc.rect(margin, margin, imageWidth, imageHeight, 'F')
      doc.setTextColor(150, 150, 150)
      doc.setFontSize(12)
      doc.text('Failed to render page', margin + imageWidth / 2, margin + imageHeight / 2, {
        align: 'center',
        baseline: 'middle',
      })
    }

    if (opts.cropMarks) {
      doc.setDrawColor(0, 0, 0)
      doc.setLineWidth(0.25)
      for (const line of cropMarkLines(page.trim)) {
        doc.line(line.x, line.y, line.x + line.width, line.y + line.height)
      }
    }

    opts.onProgress?.(Math.round(((i + 1) / total) * 100))
    await nextFrame()
  }

  if (failed === total) throw new Error(total === 1 ? 'The page could not be drawn' : 'None of the pages could be drawn')

  // Generate the PDF blob
  const arrayBuffer = doc.output('arraybuffer')
  return new Blob([arrayBuffer], { type: 'application/pdf' })
}

/**
 * Generate a PDF and return it as a Blob suitable for file-saving.
 * Convenience wrapper around exportToPDF.
 */
export async function exportToPDFBlob(
  templates: Template[],
  options: PDFOptions = {}
): Promise<Blob> {
  return exportToPDF(templates, options)
}

/** PDF MIME type for download/file handling */
export const PDF_MIME_TYPE = 'application/pdf'
