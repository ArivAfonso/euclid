import { getGoogleFont, getGoogleFontFile, resolveGoogleFontVariant } from '@/configs/fonts'

const fontFaces = new Map<string, FontFace>()

const parseFontWeight = (variant: string) => {
  const numeric = variant.replace('italic', '')
  if (!numeric || numeric === 'regular') return 400
  const weight = Number.parseInt(numeric, 10)
  return Number.isNaN(weight) ? 400 : weight
}

// For CSS font-family values, where names like Exo 2 are invalid unquoted. Not for
// the FontFace constructor, which keeps quotes as part of the family name.
export const quoteFontFamily = (family: string) => `"${family.replace(/["\\]/g, '\\$&')}"`

// Variant key ("regular", "700", "700italic") for a text object's weight and style
export const toFontVariant = (weight: unknown, style: unknown) => {
  const raw = String(weight ?? '400').toLowerCase()
  const numeric = raw === 'bold' ? 700 : raw === 'normal' ? 400 : Number.parseInt(raw, 10) || 400
  if (style === 'italic') return numeric === 400 ? 'italic' : `${numeric}italic`
  return numeric === 400 ? 'regular' : String(numeric)
}

// Registers the face without downloading it. The browser fetches it the first
// time something draws with it, or when waitForGoogleFont asks for it.
export const ensureGoogleFontFaceSync = (family: string, variant = 'regular') => {
  if (typeof document === 'undefined' || typeof FontFace === 'undefined' || !document.fonts) return
  const font = getGoogleFont(family)
  if (!font) return
  const resolvedVariant = resolveGoogleFontVariant(family, variant)
  if (!resolvedVariant) return

  const key = `${family}:${resolvedVariant}`
  if (fontFaces.has(key)) return

  const url = getGoogleFontFile(family, resolvedVariant)
  if (!url) return

  const face = new FontFace(family, `url("${url}")`, {
    weight: String(parseFontWeight(resolvedVariant)),
    style: resolvedVariant.includes('italic') ? 'italic' : 'normal',
    display: 'swap',
  })
  document.fonts.add(face)
  fontFaces.set(key, face)
}

export const waitForGoogleFont = async (family: string, variant = 'regular') => {
  const resolvedVariant = resolveGoogleFontVariant(family, variant)
  if (!resolvedVariant) return

  const key = `${family}:${resolvedVariant}`
  const face = fontFaces.get(key)
  if (!face || face.status === 'loaded') return

  try {
    await face.load()
  } catch (error) {
    // Forget the failed face so the next request can try again
    fontFaces.delete(key)
    document.fonts.delete(face)
    console.warn(`Failed to load Google font ${family}`, error)
  }
}

export const fetchGoogleFontBinary = async (family: string, variant = 'regular') => {
  const url = getGoogleFontFile(family, variant)
  if (!url) return undefined
  const response = await fetch(url)
  if (!response.ok) {
    throw new Error(`Failed to load font ${family} (${variant}): ${response.status}`)
  }
  return response.arrayBuffer()
}
