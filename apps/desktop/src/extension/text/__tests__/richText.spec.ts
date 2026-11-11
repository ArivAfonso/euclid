import { describe, expect, it } from 'vitest'
import { util } from 'fabric'
import { computeListMarkers, formatNumber, toAlpha, toRoman } from '@/extension/text/listMarkers'
import { balanceColumns, packColumns, type StackedLine } from '@/extension/text/columnLayout'
import { patchParagraphStyles, pruneParagraphStyles, shiftParagraphStyles } from '@/extension/text/paragraphStyles'
import { stylesToRanges } from '@/extension/text/styleSerialization'
import { normalizeLinkUrl, displayLinkUrl } from '@/extension/text/textLinks'
import { formatFieldValue } from '@/extension/text/textFields'
import { shortcutCommand } from '@/extension/text/textCommands'
import type { ParagraphStyles } from '@/extension/text/richTextTypes'

describe('list markers', () => {
  it('formats numbers, letters and roman numerals', () => {
    expect(toRoman(4)).toBe('iv')
    expect(toRoman(1994)).toBe('mcmxciv')
    expect(toAlpha(1)).toBe('a')
    expect(toAlpha(26)).toBe('z')
    expect(toAlpha(27)).toBe('aa')
    expect(formatNumber(3, 'upper-roman')).toBe('III')
    expect(formatNumber(2, 'upper-alpha')).toBe('B')
  })

  it('numbers consecutive items and nests levels', () => {
    const styles: ParagraphStyles = {
      0: { list: { type: 'number', level: 0 } },
      1: { list: { type: 'number', level: 1 } },
      2: { list: { type: 'number', level: 1 } },
      3: { list: { type: 'number', level: 0 } },
      4: { list: { type: 'number', level: 1 } },
    }
    const markers = computeListMarkers(styles, 5)
    expect([...markers.values()]).toEqual(['1.', 'a.', 'b.', '2.', 'a.'])
  })

  it('restarts after a paragraph that is not in the list', () => {
    const styles: ParagraphStyles = {
      0: { list: { type: 'number', level: 0 } },
      1: { list: { type: 'number', level: 0 } },
      3: { list: { type: 'number', level: 0 } },
    }
    const markers = computeListMarkers(styles, 4)
    expect(markers.get(0)).toBe('1.')
    expect(markers.get(1)).toBe('2.')
    expect(markers.has(2)).toBe(false)
    expect(markers.get(3)).toBe('1.')
  })

  it('uses a bullet per level unless one is chosen', () => {
    const styles: ParagraphStyles = {
      0: { list: { type: 'bullet', level: 0 } },
      1: { list: { type: 'bullet', level: 1 } },
      2: { list: { type: 'bullet', level: 0, style: '✓' } },
    }
    expect([...computeListMarkers(styles, 3).values()]).toEqual(['•', '◦', '✓'])
  })
})

describe('columns', () => {
  const lines = (count: number, height = 10): StackedLine[] =>
    Array.from({ length: count }, (_, i) => ({ top: i * height, glyph: height }))

  it('balances lines evenly across columns', () => {
    const placed = balanceColumns(lines(6), 2)
    expect(placed.map((p) => p.column)).toEqual([0, 0, 0, 1, 1, 1])
    // Each column starts at its own top
    expect(placed[3].top).toBe(0)
  })

  it('puts a single line in the first column', () => {
    expect(balanceColumns(lines(1), 3)).toEqual([{ column: 0, top: 0 }])
  })

  it('fills a fixed box column by column and keeps the overflow in the last', () => {
    const placed = packColumns(lines(7), 2, 30, true)!
    expect(placed.map((p) => p.column)).toEqual([0, 0, 0, 1, 1, 1, 1])
  })

  it('reports when lines do not fit the columns', () => {
    expect(packColumns(lines(7), 2, 30)).toBeNull()
  })
})

describe('paragraph styles', () => {
  const styles: ParagraphStyles = { 0: { align: 'center' }, 1: { list: { type: 'bullet', level: 0 } }, 2: { indent: 20 } }

  it('gives new paragraphs (Enter) the style of the one they split from', () => {
    const next = shiftParagraphStyles(styles, 1, 1)
    expect(next[1]).toEqual(styles[1])
    expect(next[2]).toEqual(styles[1])
    expect(next[3]).toEqual(styles[2])
  })

  it('drops merged paragraphs and moves the rest up (Backspace)', () => {
    // Paragraph 2 merged into 1
    const next = shiftParagraphStyles(styles, 2, -1)
    expect(next).toEqual({ 0: styles[0], 1: styles[1] })
  })

  it('merges changes and removes cleared settings', () => {
    const next = patchParagraphStyles(styles, [0, 2], { align: undefined, spaceAfter: 8 })
    expect(next[0]).toEqual({ spaceAfter: 8 })
    expect(next[2]).toEqual({ indent: 20, spaceAfter: 8 })
    expect(patchParagraphStyles({ 0: { align: 'left' } }, [0], { align: undefined })).toEqual({})
  })

  it('prunes paragraphs that no longer exist', () => {
    expect(pruneParagraphStyles(styles, 2)).toEqual({ 0: styles[0], 1: styles[1] })
    expect(pruneParagraphStyles(styles, 3)).toBe(styles)
  })
})

describe('style serialization', () => {
  it('keeps the edges of links that fabric would merge away', () => {
    const text = 'ab cd\nef'
    const styles = {
      0: { 0: { fill: 'red' }, 1: { fill: 'red', link: 'https://a.com' }, 3: { fill: 'red', link: 'https://a.com' } },
      1: { 1: { fieldId: 'x', field: 'page' } },
    }
    const ranges = stylesToRanges(styles, text, util.string.graphemeSplit)
    expect(ranges).toEqual([
      { start: 0, end: 1, style: { fill: 'red' } },
      { start: 1, end: 2, style: { fill: 'red', link: 'https://a.com' } },
      { start: 3, end: 4, style: { fill: 'red', link: 'https://a.com' } },
      // Indices skip the newline, as fabric's do
      { start: 6, end: 7, style: { fieldId: 'x', field: 'page' } },
    ])
    // And fabric reads them back into the same characters
    expect(util.stylesFromArray(ranges, text)).toEqual(styles)
  })
})

describe('links', () => {
  it('accepts web, email and phone links and adds what is missing', () => {
    expect(normalizeLinkUrl('example.com')).toBe('https://example.com/')
    expect(normalizeLinkUrl('http://example.com/a?b=1')).toBe('http://example.com/a?b=1')
    expect(normalizeLinkUrl('name@example.com')).toBe('mailto:name@example.com')
    expect(normalizeLinkUrl('tel:+15551234')).toBe('tel:+15551234')
  })

  it('refuses anything else', () => {
    expect(normalizeLinkUrl('javascript:alert(1)')).toBeNull()
    expect(normalizeLinkUrl('file:///etc/passwd')).toBeNull()
    expect(normalizeLinkUrl('not a link')).toBeNull()
    expect(normalizeLinkUrl('')).toBeNull()
  })

  it('shortens links for display', () => {
    expect(displayLinkUrl('https://example.com/')).toBe('example.com')
  })
})

describe('fields', () => {
  const context = { pageNumber: 3, pageCount: 12, title: 'Brochure', now: new Date(2026, 10, 6, 9, 5) }

  it('formats each field', () => {
    expect(formatFieldValue('page', context)).toBe('3')
    expect(formatFieldValue('pages', context)).toBe('12')
    expect(formatFieldValue('title', context)).toBe('Brochure')
    expect(formatFieldValue('title', { ...context, title: '' })).toBe('Untitled')
    expect(formatFieldValue('date', context, 'iso')).toBe('2026-11-06')
    expect(formatFieldValue('date', context, 'long')).toMatch(/2026/)
  })
})

describe('shortcuts', () => {
  const key = (code: string, shiftKey = false) => ({ code, shiftKey, altKey: false } as KeyboardEvent)

  it('maps word-processor shortcuts', () => {
    expect(shortcutCommand(key('KeyB'))).toBe('bold')
    expect(shortcutCommand(key('KeyK'))).toBe('link')
    expect(shortcutCommand(key('Digit8', true))).toBe('bulletList')
    expect(shortcutCommand(key('Digit7', true))).toBe('numberList')
    expect(shortcutCommand(key('KeyE', true))).toBe('alignCenter')
    expect(shortcutCommand(key('KeyP'))).toBeNull()
  })
})
