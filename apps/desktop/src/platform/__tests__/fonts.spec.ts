/** Installed font files, for turning text into paths */
import { afterEach, describe, expect, it } from 'vitest'
import { callsTo, importAsTauri, importAsWeb, recordInvokes, resetTauri } from './tauri'

afterEach(() => {
  resetTauri()
  delete (window as any).queryLocalFonts
})

describe('systemFontFile', () => {
  it('asks the app for the closest installed face in the Tauri app', async () => {
    const { systemFontFile } = await importAsTauri(() => import('../fonts'))
    const bytes = new Uint8Array([0, 1, 0, 0, 9]).buffer
    const invoke = recordInvokes((cmd) => (cmd === 'system_font_file' ? bytes : undefined))

    const file = await systemFontFile({ family: ' Arial ', weight: 'bold' as any, italic: true })

    expect(file?.byteLength).toBe(5)
    const [[, args]] = callsTo(invoke, 'system_font_file')
    expect(args).toEqual({ family: 'Arial', weight: 700, italic: true })
  })

  it('reports a font that isn’t installed as missing', async () => {
    const { systemFontFile } = await importAsTauri(() => import('../fonts'))
    recordInvokes(() => new ArrayBuffer(0))
    expect(await systemFontFile({ family: 'Not A Font' })).toBeUndefined()
  })

  it('defaults to the regular weight', async () => {
    const { systemFontFile } = await importAsTauri(() => import('../fonts'))
    const invoke = recordInvokes(() => new ArrayBuffer(1))
    await systemFontFile({ family: 'Georgia', weight: 'normal' as any })
    expect(callsTo(invoke, 'system_font_file')[0][1].weight).toBe(400)
  })

  it('uses the Local Font Access API in a browser that has it', async () => {
    const { systemFontFile } = await importAsWeb(() => import('../fonts'))
    const face = (style: string, size: number) => ({ family: 'Georgia', style, blob: async () => new Blob([new Uint8Array(size)]) })
    ;(window as any).queryLocalFonts = async () => [face('Bold', 3), face('Regular', 7), face('Italic', 5)]
    expect((await systemFontFile({ family: 'georgia' }))?.byteLength).toBe(7)
    expect((await systemFontFile({ family: 'Georgia', italic: true }))?.byteLength).toBe(5)
  })

  it('has nothing to offer in other browsers', async () => {
    const { systemFontFile } = await importAsWeb(() => import('../fonts'))
    expect(await systemFontFile({ family: 'Georgia' })).toBeUndefined()
  })
})
