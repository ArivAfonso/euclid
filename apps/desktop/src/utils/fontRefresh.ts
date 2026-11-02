import { cache, FabricText, type Canvas, type FabricObject } from 'fabric'
import { isPreviewFontFace } from '@/utils/fontPreview'

const usesFamily = (text: FabricText, families: Set<string>) => {
  if (families.has(text.fontFamily)) return true
  return Object.values(text.styles ?? {}).some((line) =>
    Object.values(line as Record<string, { fontFamily?: string }>).some((style) =>
      Boolean(style.fontFamily && families.has(style.fontFamily)),
    ),
  )
}

const remeasure = (objects: FabricObject[], families: Set<string>): boolean => {
  let changed = false
  objects.forEach((object) => {
    const children = (object as unknown as { _objects?: FabricObject[] })._objects
    if (children && remeasure(children, families)) changed = true
    if (object instanceof FabricText && usesFamily(object, families)) {
      object.initDimensions()
      object.set({ dirty: true })
      object.setCoords()
      changed = true
    }
  })
  return changed
}

// Fabric caches glyph widths per family. Anything measured before a font arrived
// keeps fallback-font widths until the cache is cleared, so text drawn in the new
// font ends up spaced for the old one.
export const refreshCanvasFonts = (canvas: Canvas | undefined, families: Set<string>) => {
  families.forEach((family) => cache.clearFontCache(family))
  if (canvas && remeasure(canvas.getObjects(), families)) canvas.requestRenderAll()
}

let listening = false

export const watchFontLoads = (getCanvas: () => Canvas | undefined) => {
  if (listening || typeof document === 'undefined' || !document.fonts?.addEventListener) return
  listening = true

  let pending = new Set<string>()
  let frame = 0

  document.fonts.addEventListener('loadingdone', (event) => {
    (event as FontFaceSetLoadEvent).fontfaces.forEach((face) => {
      if (!isPreviewFontFace(face.family)) pending.add(face.family.replace(/^["']|["']$/g, ''))
    })
    if (!pending.size || frame) return
    frame = requestAnimationFrame(() => {
      frame = 0
      const families = pending
      pending = new Set()
      refreshCanvasFonts(getCanvas(), families)
    })
  })
}
