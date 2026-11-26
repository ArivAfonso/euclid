import { afterEach, describe, expect, it, vi } from 'vitest'
import { callsTo, importAsTauri, importAsWeb, recordInvokes, resetTauri } from './tauri'

vi.mock('file-saver', () => ({ saveAs: vi.fn() }))

afterEach(resetTauri)

const SAVE_OPTIONS_HEADER = 'x-euclid-save-options'

/** What `open_file_dialog` sends back: name length (u32 LE), name, contents */
function openedFrame(name: string, contents: number[]): ArrayBuffer {
  const nameBytes = new TextEncoder().encode(name)
  const frame = new Uint8Array(4 + nameBytes.length + contents.length)
  new DataView(frame.buffer).setUint32(0, nameBytes.length, true)
  frame.set(nameBytes, 4)
  frame.set(contents, 4 + nameBytes.length)
  return frame.buffer
}

describe('filterFor', () => {
  it('names the file type from the extension', async () => {
    const { filterFor } = await importAsWeb(() => import('../files'))
    expect(filterFor('slide.PNG')).toEqual([{ name: 'PNG image', extensions: ['png'] }])
    expect(filterFor('deck.pptx')).toEqual([{ name: 'PowerPoint presentation', extensions: ['pptx'] }])
    expect(filterFor('data.xyz')).toEqual([{ name: 'XYZ file', extensions: ['xyz'] }])
  })

  it('has no filter without an extension', async () => {
    const { filterFor } = await importAsWeb(() => import('../files'))
    expect(filterFor('README')).toEqual([])
    expect(filterFor('.hidden')).toEqual([])
    expect(filterFor('trailing.')).toEqual([])
  })
})

describe('saveAs in the Tauri app', () => {
  it('sends the file as raw bytes, with the name and type in an ASCII header', async () => {
    const { saveAs } = await importAsTauri(() => import('../files'))
    const invoke = recordInvokes(() => 'C:\\Users\\me\\Café.png')

    const saved = await saveAs(new Blob([new Uint8Array([1, 2, 3])]), 'Café.png')

    expect(saved).toBe(true)
    const [[, body, options]] = callsTo(invoke, 'save_file_dialog')
    expect(body).toBeInstanceOf(Uint8Array)
    expect(Array.from(body as Uint8Array)).toEqual([1, 2, 3])
    const header = options.headers[SAVE_OPTIONS_HEADER]
    expect(header).toMatch(/^[\x20-\x7e]+$/)
    expect(JSON.parse(decodeURIComponent(header))).toEqual({
      defaultName: 'Café.png',
      filters: [{ name: 'PNG image', extensions: ['png'] }],
    })
  })

  it('decodes base64 and plain data URLs', async () => {
    const { saveAs } = await importAsTauri(() => import('../files'))
    const invoke = recordInvokes(() => 'saved')

    await saveAs('data:image/png;base64,AQID', 'a.png')
    await saveAs('data:text/plain,hi%21', 'b.txt')

    const [first, second] = callsTo(invoke, 'save_file_dialog')
    expect(Array.from(first[1] as Uint8Array)).toEqual([1, 2, 3])
    expect(new TextDecoder().decode(second[1] as Uint8Array)).toBe('hi!')
  })

  it('resolves false when the user cancels the dialog', async () => {
    const { saveAs } = await importAsTauri(() => import('../files'))
    recordInvokes(() => null)
    await expect(saveAs(new Blob(['x']), 'a.json')).resolves.toBe(false)
  })

  it('rejects when the file cannot be written', async () => {
    const { saveAs } = await importAsTauri(() => import('../files'))
    recordInvokes(() => {
      throw 'could not write C:\\locked.png: Access is denied.'
    })
    await expect(saveAs(new Blob(['x']), 'locked.png')).rejects.toMatch(/Access is denied/)
  })

  it('never falls back to a browser download', async () => {
    const { saveAs } = await importAsTauri(() => import('../files'))
    const browser = await import('file-saver')
    recordInvokes(() => 'saved')
    await saveAs(new Blob(['x']), 'a.json')
    expect(browser.saveAs).not.toHaveBeenCalled()
  })
})

describe('saveAs in the browser', () => {
  it('downloads with file-saver and makes no IPC call', async () => {
    const { saveAs } = await importAsWeb(() => import('../files'))
    const browser = await import('file-saver')
    const blob = new Blob(['x'])

    await expect(saveAs(blob, 'a.json')).resolves.toBe(true)
    expect(browser.saveAs).toHaveBeenCalledWith(blob, 'a.json')
  })
})

describe('openFile in the Tauri app', () => {
  it('passes the title and filters and reads the picked file', async () => {
    const { openFile } = await importAsTauri(() => import('../files'))
    const invoke = recordInvokes(() => openedFrame('Präsentation.pptx', [9, 8, 7]))
    const filters = [{ name: 'PowerPoint presentation', extensions: ['pptx'] }]

    const file = await openFile({ title: 'Import PowerPoint File', filters })

    expect(callsTo(invoke, 'open_file_dialog')[0][1]).toEqual({ title: 'Import PowerPoint File', filters })
    expect(file?.name).toBe('Präsentation.pptx')
    expect(Array.from(new Uint8Array(file!.data))).toEqual([9, 8, 7])
  })

  it('resolves null when the user cancels', async () => {
    const { openFile } = await importAsTauri(() => import('../files'))
    recordInvokes(() => new ArrayBuffer(0))
    await expect(openFile({ filters: [] })).resolves.toBeNull()
  })
})

describe('decodeOpenedFile', () => {
  it('reads the byte array from the fallback IPC too', async () => {
    const { decodeOpenedFile } = await importAsWeb(() => import('../files'))
    const asArray = Array.from(new Uint8Array(openedFrame('a.pptx', [1, 2])))
    const file = decodeOpenedFile(asArray)
    expect(file?.name).toBe('a.pptx')
    expect(Array.from(new Uint8Array(file!.data))).toEqual([1, 2])
    expect(decodeOpenedFile([])).toBeNull()
  })
})
