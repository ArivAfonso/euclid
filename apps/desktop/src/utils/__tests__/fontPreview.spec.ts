import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { buildPreviewCssUrl, getFontPreview, isPreviewFontFace, parsePreviewSource, requestFontPreviews } from '../fontPreview'

const flush = () => new Promise((resolve) => setTimeout(resolve))

describe('preview helpers', () => {
  it('requests only the glyphs of the font name, in an exact variant', () => {
    const url = new URL(buildPreviewCssUrl('Exo 2', '300italic'))
    expect(url.searchParams.get('family')).toBe('Exo 2:300italic')
    expect(url.searchParams.get('text')).toBe('Exo 2')
  })

  it('reads the font file out of the stylesheet', () => {
    const css = "@font-face { src: url(https://fonts.gstatic.com/l/font?kit=abc&v=1) format('woff2'); }"
    expect(parsePreviewSource(css)).toBe('https://fonts.gstatic.com/l/font?kit=abc&v=1')
    expect(parsePreviewSource('/* nothing */')).toBeUndefined()
  })

  it('recognizes preview faces however the family is quoted', () => {
    expect(isPreviewFontFace('"euclid-preview-Roboto"')).toBe(true)
    expect(isPreviewFontFace('Roboto')).toBe(false)
  })
})

describe('requestFontPreviews', () => {
  const fetchMock = vi.fn()

  beforeEach(() => {
    fetchMock.mockReset()
    fetchMock.mockResolvedValue({ ok: true, text: async () => 'src: url(https://fonts.gstatic.com/x.woff2)' })
    vi.stubGlobal('fetch', fetchMock)
    vi.stubGlobal('FontFace', class {
      load = async () => this
    })
  })

  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('never registers a preview under the real family name', async () => {
    requestFontPreviews(['Lato'])
    await flush()
    expect(getFontPreview('Lato')).toBe('euclid-preview-Lato')
  })

  it('does not fetch a font twice', async () => {
    requestFontPreviews(['Oswald'])
    requestFontPreviews(['Oswald'])
    await flush()
    requestFontPreviews(['Oswald'])
    await flush()
    expect(fetchMock).toHaveBeenCalledTimes(1)
  })

  it('limits concurrent downloads and drops rows that scrolled away', async () => {
    const many = Array.from({ length: 20 }, (_, index) => `Scrolled Font ${index}`)
    requestFontPreviews(many)
    expect(fetchMock).toHaveBeenCalledTimes(6)

    // The list moved on: only the new row is still wanted
    requestFontPreviews(['Visible Font'])
    await flush()
    await flush()
    const requested = fetchMock.mock.calls.map(([url]) => new URL(url).searchParams.get('text'))
    expect(requested).toContain('Visible Font')
    expect(requested).toHaveLength(7)
  })

  it('marks a font as having no preview when the request fails', async () => {
    fetchMock.mockResolvedValue({ ok: false, status: 400 })
    requestFontPreviews(['Failing Font'])
    await flush()
    expect(getFontPreview('Failing Font')).toBe('')
  })
})
