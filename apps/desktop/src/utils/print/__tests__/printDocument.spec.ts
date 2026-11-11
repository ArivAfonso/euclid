import { describe, expect, it } from 'vitest'
import { buildPrintHtml } from '@/utils/print/printDocument'
import { computeSheetLayout, type LayoutOptions } from '@/utils/print/printLayout'

const a4: LayoutOptions = { paper: 'a4', orientation: 'auto', margin: 'none', scale: 'fit', cropMarks: false }

describe('buildPrintHtml', () => {
  it('uses one @page size when every sheet matches', () => {
    const layout = computeSheetLayout({ width: 100, height: 100 }, a4)
    const html = buildPrintHtml([{ layout, src: 'page-1.png' }, { layout, src: 'page-2.png' }], { grayscale: false, cropMarks: false })
    expect(html).toContain('@page { size: 210mm 297mm; margin: 0; }')
    expect(html.match(/<section class="sheet"/g)).toHaveLength(2)
    expect(html).toContain('src="page-2.png"')
    expect(html).not.toContain('grayscale')
    expect(html).not.toContain('class="mark')
  })

  it('names a page size per sheet size when they differ', () => {
    const options = { ...a4, paper: 'design' as const }
    const html = buildPrintHtml([
      { layout: computeSheetLayout({ width: 90, height: 54 }, options), src: 'a.png' },
      { layout: computeSheetLayout({ width: 100, height: 100 }, options), src: 'b.png' },
    ], { grayscale: false, cropMarks: false })
    expect(html).toContain('@page size-0 { size: 90mm 54mm; margin: 0; }')
    expect(html).toContain('@page size-1 { size: 100mm 100mm; margin: 0; }')
    expect(html).toContain('page:size-1;')
  })

  it('adds grayscale and crop marks when asked', () => {
    const layout = computeSheetLayout({ width: 100, height: 100 }, { ...a4, cropMarks: true })
    const html = buildPrintHtml([{ layout, src: 'p.png' }], { grayscale: true, cropMarks: true })
    expect(html).toContain('filter: grayscale(1)')
    expect(html.match(/class="mark /g)).toHaveLength(8)
  })

  it('escapes image URLs', () => {
    const layout = computeSheetLayout({ width: 100, height: 100 }, a4)
    const html = buildPrintHtml([{ layout, src: 'x"><script>' }], { grayscale: false, cropMarks: false })
    expect(html).not.toContain('<script>')
    expect(html).toContain('x&quot;>&lt;script>')
  })
})
