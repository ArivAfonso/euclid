import { afterEach, describe, expect, it, vi } from 'vitest'
import { cache, Group, Rect, Textbox, type Canvas } from 'fabric'
import { refreshCanvasFonts } from '../fontRefresh'

const canvasWith = (...objects: unknown[]) => ({ getObjects: () => objects, requestRenderAll: vi.fn() }) as unknown as Canvas & { requestRenderAll: ReturnType<typeof vi.fn> }

describe('refreshCanvasFonts', () => {
  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('drops the cached glyph widths of the font that arrived', () => {
    const clear = vi.spyOn(cache, 'clearFontCache')
    refreshCanvasFonts(undefined, new Set(['Exo 2']))
    expect(clear).toHaveBeenCalledWith('Exo 2')
  })

  it('re-measures text using the font, directly, in a group or in inline styles', () => {
    const direct = new Textbox('a', { fontFamily: 'Exo 2' })
    const grouped = new Textbox('b', { fontFamily: 'Exo 2' })
    const inline = new Textbox('c', { fontFamily: 'Lato', styles: { 0: { 0: { fontFamily: 'Exo 2' } } } as never })
    const other = new Textbox('d', { fontFamily: 'Lato' })
    const spies = [direct, grouped, inline, other].map((text) => vi.spyOn(text, 'initDimensions'))
    const canvas = canvasWith(direct, new Group([grouped]), inline, other, new Rect())

    refreshCanvasFonts(canvas, new Set(['Exo 2']))

    expect(spies.map((spy) => spy.mock.calls.length)).toEqual([1, 1, 1, 0])
    expect(canvas.requestRenderAll).toHaveBeenCalledTimes(1)
  })

  it('skips the render when nothing on the canvas uses the font', () => {
    const canvas = canvasWith(new Textbox('a', { fontFamily: 'Lato' }))
    refreshCanvasFonts(canvas, new Set(['Exo 2']))
    expect(canvas.requestRenderAll).not.toHaveBeenCalled()
  })
})
