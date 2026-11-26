/**
 * Saving and opening files (`desktop.fs` and `saveAs` in
 * docs/TAURI_MIGRATION_PLAN.md).
 *
 * In the Tauri app both go through native dialogs (`save_file_dialog` and
 * `open_file_dialog` in src-tauri/src/files.rs), with the file as raw bytes.
 * The web build keeps the browser behaviour: a download, and a file input.
 */
import { invoke } from '@tauri-apps/api/core'
import { saveAs as browserSaveAs } from 'file-saver'
import { isTauri } from './env'

export interface FileFilter {
  /** Shown in the dialog's file type list, e.g. "PNG image" */
  name: string
  /** Without the dot, e.g. `['png']` */
  extensions: string[]
}

/** Must match `SAVE_OPTIONS_HEADER` in src-tauri/src/files.rs */
const SAVE_OPTIONS_HEADER = 'x-euclid-save-options'

const FILE_TYPES: Record<string, string> = {
  csv: 'CSV file',
  jpeg: 'JPEG image',
  jpg: 'JPEG image',
  json: 'JSON file',
  pdf: 'PDF document',
  png: 'PNG image',
  pptx: 'PowerPoint presentation',
  svg: 'SVG image',
  tif: 'TIFF image',
  tiff: 'TIFF image',
  webp: 'WebP image',
  zip: 'ZIP archive',
}

/** The Save dialog's file type for `fileName`, from its extension */
export function filterFor(fileName: string): FileFilter[] {
  const dot = fileName.lastIndexOf('.')
  if (dot <= 0 || dot === fileName.length - 1) return []
  const ext = fileName.slice(dot + 1).toLowerCase()
  return [{ name: FILE_TYPES[ext] ?? `${ext.toUpperCase()} file`, extensions: [ext] }]
}

/** Decodes a `data:` URL; anything else (a blob: or http URL) is fetched */
async function toBytes(data: Blob | string): Promise<Uint8Array> {
  if (typeof data !== 'string') return new Uint8Array(await data.arrayBuffer())

  const comma = data.indexOf(',')
  if (!data.startsWith('data:') || comma < 0) return new Uint8Array(await (await fetch(data)).arrayBuffer())

  const meta = data.slice(5, comma)
  const payload = data.slice(comma + 1)
  if (!/;base64$/i.test(meta)) return new TextEncoder().encode(decodeURIComponent(payload))
  const binary = atob(payload)
  const bytes = new Uint8Array(binary.length)
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i)
  return bytes
}

/**
 * Saves `data` as `fileName`. Takes the same arguments as file-saver's
 * `saveAs`: a Blob, or a data URL.
 *
 * In the Tauri app this opens the native Save dialog with `fileName` filled
 * in. Resolves to `false` if the user cancels it, `true` otherwise (always
 * `true` in a browser, which gives no answer).
 */
export async function saveAs(data: Blob | string, fileName: string): Promise<boolean> {
  if (!isTauri) {
    browserSaveAs(data, fileName)
    return true
  }

  const options = { defaultName: fileName, filters: filterFor(fileName) }
  const path = await invoke<string | null>('save_file_dialog', await toBytes(data), {
    // The body is the file, so the options travel in a header (ASCII only, hence the encoding)
    headers: { [SAVE_OPTIONS_HEADER]: encodeURIComponent(JSON.stringify(options)) },
  })
  return path !== null
}

export interface OpenedFile {
  name: string
  data: ArrayBuffer
}

export interface OpenFileOptions {
  /** Dialog title (Tauri only; browsers don't let a page set one) */
  title?: string
  filters: FileFilter[]
}

/**
 * Reads the frame `open_file_dialog` returns: the name's byte length
 * (u32, little-endian), the UTF-8 name, then the file. Empty means cancelled.
 * Tauri's fallback IPC delivers the bytes as a plain array instead.
 */
export function decodeOpenedFile(response: ArrayBuffer | number[]): OpenedFile | null {
  const buffer = Array.isArray(response) ? new Uint8Array(response).buffer : response
  if (buffer.byteLength === 0) return null
  const nameLength = new DataView(buffer).getUint32(0, true)
  const name = new TextDecoder().decode(new Uint8Array(buffer, 4, nameLength))
  return { name, data: buffer.slice(4 + nameLength) }
}

function pickWithInput(filters: FileFilter[]): Promise<OpenedFile | null> {
  return new Promise((resolve, reject) => {
    const input = document.createElement('input')
    input.type = 'file'
    input.accept = filters.flatMap((filter) => filter.extensions.map((ext) => `.${ext}`)).join(',')
    input.addEventListener('cancel', () => resolve(null))
    input.addEventListener('change', () => {
      const file = input.files?.[0]
      if (!file) return resolve(null)
      file.arrayBuffer().then((data) => resolve({ name: file.name, data }), reject)
    })
    input.click()
  })
}

/**
 * Asks the user for one file and reads it. Resolves to `null` if they cancel.
 * Native Open dialog in the Tauri app, a file input elsewhere.
 */
export async function openFile(options: OpenFileOptions): Promise<OpenedFile | null> {
  if (!isTauri) return pickWithInput(options.filters)
  const response = await invoke<ArrayBuffer | number[]>('open_file_dialog', { title: options.title, filters: options.filters })
  return decodeOpenedFile(response)
}
