/**
 * Builds the HTML document that is actually printed: one fixed-size sheet per
 * page, each holding its rendered design, cut to the printable area.
 */
import { cropMarkLines, type Box, type SheetLayout } from './printLayout'

export interface PrintSheet {
  layout: SheetLayout
  /** Image URL: a blob: URL, or a relative file name next to the document */
  src: string
}

export interface PrintDocumentOptions {
  grayscale: boolean
  cropMarks: boolean
}

/**
 * Taken off each sheet's height: a sheet exactly as tall as the page can round
 * up by a device pixel and spill a blank page after every sheet.
 */
const PAGE_FIT_EPSILON_MM = 0.2

const mm = (value: number) => `${Number(value.toFixed(3))}mm`
const escapeAttr = (value: string) => value.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;')
const placement = (box: Box) => `left:${mm(box.x)};top:${mm(box.y)};width:${mm(box.width)};height:${mm(box.height)}`

const sizeKey = (layout: SheetLayout) => `${mm(layout.sheet.width)} ${mm(layout.sheet.height)}`

export function buildPrintHtml(sheets: PrintSheet[], options: PrintDocumentOptions): string {
  // One @page size covers the common case. Mixed sizes (pages of different
  // dimensions printed at design size) get a named page each.
  const sizes = [...new Set(sheets.map((sheet) => sizeKey(sheet.layout)))]
  const pageRules = sizes.length <= 1
    ? `@page { size: ${sizes[0] ?? 'auto'}; margin: 0; }`
    : ['@page { margin: 0; }', ...sizes.map((size, i) => `@page size-${i} { size: ${size}; margin: 0; }`)].join('\n')

  const body = sheets.map(({ layout, src }) => {
    const { sheet, image, clip, trim } = layout
    const named = sizes.length > 1 ? `page:size-${sizes.indexOf(sizeKey(layout))};` : ''
    const imageInClip = { x: image.x - clip.x, y: image.y - clip.y, width: image.width, height: image.height }
    const marks = options.cropMarks
      ? cropMarkLines(trim).map((line) =>
        `<div class="mark ${line.width ? 'h' : 'v'}" style="${placement(line)}"></div>`).join('')
      : ''
    return `<section class="sheet" style="${named}width:${mm(sheet.width)};height:${mm(sheet.height - PAGE_FIT_EPSILON_MM)}">` +
      `<div class="clip" style="${placement(clip)}"><img src="${escapeAttr(src)}" alt="" style="${placement(imageInClip)}"></div>` +
      `${marks}</section>`
  }).join('\n')

  return `<!doctype html>
<html>
<head>
<meta charset="utf-8">
<title>Euclid print</title>
<style>
${pageRules}
* { box-sizing: border-box; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
html, body { margin: 0; padding: 0; background: #fff; }
.sheet { position: relative; overflow: hidden; break-after: page; page-break-after: always; }
.sheet:last-child { break-after: auto; page-break-after: auto; }
.clip { position: absolute; overflow: hidden; }
.clip img { position: absolute; display: block; max-width: none; }
.mark { position: absolute; border: 0 solid #000; }
.mark.h { border-top-width: 0.2mm; }
.mark.v { border-left-width: 0.2mm; }
${options.grayscale ? '.clip img { filter: grayscale(1); }' : ''}
</style>
</head>
<body>
${body}
</body>
</html>`
}
