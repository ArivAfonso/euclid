import { describe, expect, it } from 'vitest'
import { Textbox } from '@/extension/object/Textbox'
import { applyCharStyle, refreshFields, toggleList } from '@/extension/text/richTextCommands'
import { LINK_COLOR, LIST_INDENT_EM } from '@/extension/text/richTextTypes'

const make = (text: string, options: Record<string, unknown> = {}) =>
  new Textbox(text, { width: 300, fontSize: 20, left: 0, top: 0, ...options })

const styleAt = (tb: Textbox, line: number, char: number) => (tb.styles[line] as any)?.[char]

describe('paragraph styles follow editing', () => {
  it('continues a list when Enter splits an item', () => {
    const tb = make('one\ntwo', { paragraphStyles: { 0: { list: { type: 'bullet', level: 0 } } } })
    tb.insertChars('\n', undefined, 3)
    expect(tb.text).toBe('one\n\ntwo')
    expect(tb.paragraphStyles[1]).toEqual({ list: { type: 'bullet', level: 0 } })
    expect(tb.paragraphStyles[2]).toBeUndefined()
  })

  it('merges a paragraph into the one before it, which keeps its own style', () => {
    const tb = make('a\nb\nc', { paragraphStyles: { 1: { align: 'center' }, 2: { indent: 10 } } })
    tb.removeChars(1, 2)
    expect(tb.text).toBe('ab\nc')
    expect(tb.paragraphStyles).toEqual({ 1: { indent: 10 } })
  })
})

describe('layout', () => {
  it('indents list items and places their marker', () => {
    const tb = make('item', { paragraphStyles: { 0: { list: { type: 'number', level: 1 } } } })
    const step = 20 * LIST_INDENT_EM
    expect(tb._getLineLeftOffset(0)).toBeCloseTo(2 * step)
    expect(tb.__lineLayout![0].marker).toEqual({ text: 'a.', x: step })
  })

  it('adds space between paragraphs', () => {
    const tb = make('a\nb', { paragraphStyles: { 0: { spaceAfter: 20 }, 1: { spaceBefore: 5 } } })
    const [first, second] = tb.__lineLayout!
    expect(second.top).toBeCloseTo(first.advance + 25)
    expect(tb.height).toBeCloseTo(second.top + second.glyph)
  })

  it('balances lines across columns', () => {
    const tb = make('1\n2\n3\n4\n5\n6', { columns: 2, columnGap: 20 })
    const boxes = tb.__lineLayout!
    expect(boxes.map((box) => box.column)).toEqual([0, 0, 0, 1, 1, 1])
    expect(boxes[3].top).toBe(0)
    expect(boxes[3].x).toBeCloseTo((300 - 20) / 2 + 20)
    expect(tb.height).toBeCloseTo(boxes[2].top + boxes[2].glyph)
  })

  it('shrinks text to fit a fixed box', () => {
    const tb = make('1\n2\n3\n4\n5\n6\n7\n8', { autoFit: 'shrink', fixedHeight: 60 })
    expect(tb.height).toBe(60)
    expect(tb._fitScale).toBeLessThan(1)
    expect(tb.__contentHeight!).toBeLessThanOrEqual(60)
  })

  it('aligns paragraphs on their own', () => {
    const tb = make('left\nright', { paragraphStyles: { 1: { align: 'right' } } })
    expect(tb._getLineLeftOffset(0)).toBe(0)
    expect(tb._getLineLeftOffset(1)).toBeCloseTo(300 - tb.getLineWidth(1))
  })

  it('stretches justified lines to the full width, except the last', () => {
    const words = Array.from({ length: 40 }, () => 'word').join(' ')
    // The test canvas measures a 20px glyph as 0.4px wide, so a narrow box is what wraps
    const tb = make(words, { textAlign: 'justify', width: 20 })
    const boxes = tb.__lineLayout!
    expect(boxes.length).toBeGreaterThan(1)
    const lastBound = (line: number) => {
      const bounds = tb.__charBounds[line]
      const last = bounds[tb._textLines[line].length - 1]
      return last.left + last.width
    }
    expect(lastBound(0)).toBeCloseTo(boxes[0].width, 0)
    expect(boxes[boxes.length - 1].justified).toBe(false)
  })
})

describe('links and fields', () => {
  it('keeps link boundaries through save and load', async () => {
    const tb = make('click here please')
    tb.setSelectionStyles({ link: 'https://a.com', underline: true, fill: LINK_COLOR } as any, 6, 10)
    const copy = (await Textbox.fromObject(tb.toObject() as any)) as unknown as Textbox
    const links = Array.from({ length: copy.text.length }, (_, i) => (copy.charStyleAt(i)?.link ? 1 : 0)).join('')
    expect(links).toBe('00000011110000000')
  })

  it('does not extend a link by typing after it', () => {
    const tb = make('link rest')
    tb.setSelectionStyles({ link: 'https://a.com', underline: true, fill: LINK_COLOR } as any, 0, 4)
    tb.insertChars('s', undefined, 4)
    expect(styleAt(tb, 0, 3)?.link).toBe('https://a.com')
    expect(styleAt(tb, 0, 4)?.link).toBeUndefined()
    expect(styleAt(tb, 0, 4)?.underline).toBeUndefined()
  })

  it('updates fields and never lets typing join one', () => {
    const tb = make('Page 1 of 1')
    tb.setSelectionStyles({ field: 'page', fieldId: 'p' } as any, 5, 6)
    tb.setSelectionStyles({ field: 'pages', fieldId: 'n' } as any, 10, 11)
    expect(refreshFields(tb, { pageNumber: 12, pageCount: 30, title: '' })).toBe(true)
    expect(tb.text).toBe('Page 12 of 30')
    expect(styleAt(tb, 0, 6)?.fieldId).toBe('p')

    tb.insertChars('!', undefined, 13)
    expect(styleAt(tb, 0, 13)?.fieldId).toBeUndefined()
  })

  it('turns what is left of a partly deleted field into plain text', () => {
    const tb = make('Page 12')
    tb.setSelectionStyles({ field: 'page', fieldId: 'p' } as any, 5, 7)
    tb.removeChars(6, 7)
    expect(styleAt(tb, 0, 5)?.fieldId).toBeUndefined()
    expect(refreshFields(tb, { pageNumber: 99, pageCount: 99, title: '' })).toBe(false)
    expect(tb.text).toBe('Page 1')
  })
})

describe('commands outside editing', () => {
  it('formats the whole box and drops per-character overrides', () => {
    const tb = make('mixed')
    tb.setSelectionStyles({ fontWeight: '400' }, 0, 2)
    applyCharStyle(tb, { fontWeight: '700' })
    expect(tb.fontWeight).toBe('700')
    expect(styleAt(tb, 0, 0)?.fontWeight).toBeUndefined()
  })

  it('toggles a list on every paragraph and off again', () => {
    const tb = make('a\nb')
    toggleList(tb, 'number')
    expect(tb.paragraphStyles[0].list?.type).toBe('number')
    expect(tb.paragraphStyles[1].list?.type).toBe('number')
    toggleList(tb, 'number')
    expect(tb.paragraphStyles).toEqual({})
  })
})
