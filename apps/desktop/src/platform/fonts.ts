/**
 * Installed (system) fonts, as font files.
 *
 * In the Tauri app this is the `system_font_file` command (src-tauri/src/fonts.rs),
 * which finds the file by family name. Browsers only have the Local Font
 * Access API (Chromium, behind a permission prompt); elsewhere there's nothing.
 */
import { invoke } from '@tauri-apps/api/core'
import { isTauri } from './env'

export interface SystemFontQuery {
  family: string
  /** 100–900; defaults to 400 */
  weight?: number
  italic?: boolean
}

const toWeight = (weight: unknown): number => {
  if (weight === 'bold') return 700
  const value = Number(weight)
  return Number.isFinite(value) && value > 0 ? Math.round(value) : 400
}

/**
 * The bytes of the installed font closest to `query`, or `undefined` when the
 * family isn't installed (or can't be read here).
 */
export async function systemFontFile(query: SystemFontQuery): Promise<ArrayBuffer | undefined> {
  const family = query.family.trim()
  if (!family) return undefined
  try {
    if (isTauri) {
      const response = await invoke<ArrayBuffer | number[]>('system_font_file', {
        family,
        weight: toWeight(query.weight),
        italic: !!query.italic,
      })
      const buffer = Array.isArray(response) ? new Uint8Array(response).buffer : response
      return buffer.byteLength ? buffer : undefined
    }
    const queryLocalFonts = (window as any).queryLocalFonts as undefined | (() => Promise<{ family: string; style: string; blob(): Promise<Blob> }[]>)
    if (!queryLocalFonts) return undefined
    const faces = (await queryLocalFonts()).filter((face) => face.family.toLowerCase() === family.toLowerCase())
    const wanted = query.italic ? /italic|oblique/i : /^(regular|normal|book|roman)$/i
    const face = faces.find((item) => wanted.test(item.style)) ?? faces[0]
    return face ? await (await face.blob()).arrayBuffer() : undefined
  } catch (err) {
    console.warn(`Could not read the installed font "${family}":`, err)
    return undefined
  }
}
