import { shallowReactive } from 'vue'
import { resolveGoogleFontVariant } from '@/configs/fonts'

// Font picker rows only ever draw the font's own name, so they load a subset
// holding just those glyphs (1-4 KB) instead of the full file (up to several MB).
// The subset gets its own family name: registered under the real name it would
// win over the full font on the canvas and render missing glyphs.
const PREVIEW_PREFIX = 'euclid-preview-'
const MAX_CONCURRENT = 6

// family -> preview family, or '' when no preview is available
const previews = shallowReactive(new Map<string, string>())
const inFlight = new Set<string>()
let queue: string[] = []

export const isPreviewFontFace = (family: string) => family.replace(/["']/g, '').startsWith(PREVIEW_PREFIX)

export const getFontPreview = (family: string) => previews.get(family)

export const buildPreviewCssUrl = (family: string, variant: string) =>
  `https://fonts.googleapis.com/css?family=${encodeURIComponent(`${family}:${variant}`)}&text=${encodeURIComponent(family)}`

export const parsePreviewSource = (css: string) => css.match(/url\((https:[^)]+)\)/)?.[1]

const loadPreview = async (family: string) => {
  const variant = resolveGoogleFontVariant(family) ?? 'regular'
  const response = await fetch(buildPreviewCssUrl(family, variant))
  if (!response.ok) throw new Error(`Preview request failed: ${response.status}`)

  const source = parsePreviewSource(await response.text())
  if (!source) throw new Error('Preview source not found')

  const previewFamily = `${PREVIEW_PREFIX}${family.replace(/[^a-zA-Z0-9]+/g, '-')}`
  const face = new FontFace(previewFamily, `url("${source}")`)
  await face.load()
  document.fonts.add(face)
  previews.set(family, previewFamily)
}

const pump = () => {
  while (inFlight.size < MAX_CONCURRENT && queue.length) {
    const family = queue.shift() as string
    inFlight.add(family)
    loadPreview(family)
      .catch(() => {
        // Offline failures stay unresolved so the row retries once it is back in view
        if (navigator.onLine !== false) previews.set(family, '')
      })
      .finally(() => {
        inFlight.delete(family)
        pump()
      })
  }
}

// Replaces the pending queue, so rows that scrolled away before their turn are
// never fetched.
export const requestFontPreviews = (families: string[]) => {
  if (typeof document === 'undefined' || typeof FontFace === 'undefined') return
  queue = families.filter((family) => !previews.has(family) && !inFlight.has(family))
  pump()
}
