import { describe, expect, it } from 'vitest'
import { buildFontRows, DEFAULT_FONT_FILTERS, type FontFilters, type FontRow } from '../fontLibrary'
import { toFontVariant } from '../googleFonts'

const build = (filters: Partial<FontFilters> = {}, input: { projectFonts?: string[]; customFonts?: string[]; favorites?: string[] } = {}) =>
  buildFontRows({
    projectFonts: input.projectFonts ?? [],
    customFonts: input.customFonts ?? [],
    favorites: new Set(input.favorites ?? []),
    filters: { ...DEFAULT_FONT_FILTERS, ...filters },
  })

const headings = (rows: FontRow[]) => rows.flatMap((row) => row.kind === 'heading' ? [row.label] : [])
const families = (rows: FontRow[]) => rows.flatMap((row) => row.kind === 'font' ? [row.family] : [])

describe('buildFontRows', () => {
  it('orders sections as project, custom, popular, all and hides empty ones', () => {
    expect(headings(build())).toEqual(['Popular', 'All Fonts'])
    expect(headings(build({}, { projectFonts: ['Roboto'], customFonts: ['My Font'] })))
      .toEqual(['Project Fonts', 'Custom Fonts', 'Popular', 'All Fonts'])
  })

  it('gives every row a unique key while a font appears in several sections', () => {
    const rows = build({}, { projectFonts: ['Roboto'] })
    expect(families(rows).filter((family) => family === 'Roboto').length).toBeGreaterThan(1)
    expect(new Set(rows.map((row) => row.key)).size).toBe(rows.length)
  })

  it('lists each match once when searching, exact prefixes first', () => {
    const rows = build({ search: 'inter' }, { projectFonts: ['Inter'] })
    const names = families(rows)
    expect(names[0]).toBe('Inter')
    expect(new Set(names).size).toBe(names.length)
    expect(names.every((name) => name.toLowerCase().includes('inter'))).toBe(true)
    expect(headings(rows)).not.toContain('Popular')
  })

  it('filters by category but keeps non-Google fonts, which have no category data', () => {
    const names = families(build({ category: 'monospace' }, { customFonts: ['My Font'] }))
    expect(names).toContain('My Font')
    expect(names).toContain('Inconsolata')
    expect(names).not.toContain('Roboto')
  })

  it('narrows to one source', () => {
    expect(families(build({ source: 'custom' }, { customFonts: ['My Font'], projectFonts: ['Roboto'] }))).toEqual(['My Font'])
    expect(families(build({ source: 'google' }, { customFonts: ['My Font'] }))).not.toContain('My Font')
  })

  it('shows only favorites when asked', () => {
    expect(families(build({ favoritesOnly: true }, { favorites: ['Lato', 'My Font'], customFonts: ['My Font'] })).sort())
      .toEqual(['Lato', 'My Font'])
  })

  it('applies subset and variant filters', () => {
    expect(families(build({ subset: 'japanese' }))).toContain('Noto Sans JP')
    expect(families(build({ subset: 'japanese' }))).not.toContain('Lato')
    expect(families(build({ minVariants: 18 }))).toContain('Roboto')
    expect(families(build({ minVariants: 18 }))).not.toContain('Bebas Neue')
  })

  it('returns nothing when no font matches', () => {
    expect(build({ search: 'zzzzzz-no-such-font' })).toEqual([])
  })
})

describe('toFontVariant', () => {
  it.each([
    ['normal', 'normal', 'regular'],
    [400, 'normal', 'regular'],
    ['400', 'italic', 'italic'],
    ['bold', 'normal', '700'],
    ['700', 'italic', '700italic'],
    [undefined, undefined, 'regular'],
  ])('maps weight %s and style %s to %s', (weight, style, expected) => {
    expect(toFontVariant(weight, style)).toBe(expected)
  })
})
