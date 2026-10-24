/**
 * Preset thumbnails, drawn through the same warp pipeline as the canvas so
 * a tile shows exactly what the preset does. Glyphs are white on transparent:
 * the panel uses them as CSS masks and colours them with the theme.
 */
import { WarpSettings, buildWarpMesh, computeWarpGeometry } from '@/utils/warp'
import { renderWarpMesh } from './renderer'

const FONT = '800 40px Inter, "Segoe UI", system-ui, sans-serif'
const cache = new Map<string, string>()

const textSource = (text: string) => {
  const canvas = document.createElement('canvas')
  let ctx = canvas.getContext('2d')
  if (!ctx) return null
  ctx.font = FONT
  canvas.width = Math.ceil(ctx.measureText(text).width || text.length * 26) + 8
  canvas.height = 52
  // Resizing resets the context state
  ctx = canvas.getContext('2d') as CanvasRenderingContext2D
  ctx.font = FONT
  ctx.fillStyle = '#ffffff'
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillText(text, canvas.width / 2, canvas.height / 2 + 2)
  return canvas
}

const cardSource = () => {
  const canvas = document.createElement('canvas')
  canvas.width = 120
  canvas.height = 80
  const ctx = canvas.getContext('2d')
  if (!ctx) return null
  ctx.fillStyle = '#ffffff'
  ctx.beginPath()
  ctx.roundRect?.(2, 2, 116, 76, 10)
  ctx.fill()
  // Punch a grid and a label out of the card so the 3D turn reads clearly
  ctx.globalCompositeOperation = 'destination-out'
  ctx.lineWidth = 2
  for (let x = 20; x < 120; x += 20) ctx.fillRect(x - 1, 8, 2, 64)
  for (let y = 20; y < 80; y += 20) ctx.fillRect(8, y - 1, 104, 2)
  ctx.font = '900 34px Inter, "Segoe UI", system-ui, sans-serif'
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillText('3D', 60, 42)
  return canvas
}

const render = (key: string, makeSource: () => HTMLCanvasElement | null, warp: WarpSettings, width: number, height: number) => {
  const cached = cache.get(key)
  if (cached) return cached
  const source = makeSource()
  if (!source) return ''
  try {
    const box = { width: source.width, height: source.height }
    const geometry = computeWarpGeometry(warp, box)
    // A thumbnail needs far fewer cells than the canvas
    const mesh = buildWarpMesh(warp, box, 0, 0, 600)
    const pad = 6
    const scale = Math.min((width - pad * 2) / geometry.width, (height - pad * 2) / geometry.height)
    const out = document.createElement('canvas')
    out.width = width
    out.height = height
    const ctx = out.getContext('2d')
    if (!ctx) return ''
    const target = {
      originX: mesh.bounds.x0,
      originY: mesh.bounds.y0,
      scaleX: scale,
      scaleY: scale,
      width: Math.max(1, Math.ceil((mesh.bounds.x1 - mesh.bounds.x0) * scale)),
      height: Math.max(1, Math.ceil((mesh.bounds.y1 - mesh.bounds.y0) * scale)),
    }
    const warped = renderWarpMesh(source, mesh, target)
    // Centre the warped bounds (extrusion included) in the tile
    const left = width / 2 + (mesh.bounds.x0 - geometry.offset.x) * scale
    const top = height / 2 + (mesh.bounds.y0 - geometry.offset.y) * scale
    const { x: ex, y: ey } = geometry.extrude
    if (ex || ey) {
      ctx.globalAlpha = 0.45
      const steps = Math.max(1, Math.ceil(Math.hypot(ex, ey) * scale))
      for (let i = steps; i >= 1; i--) ctx.drawImage(warped, left + (ex * scale * i) / steps, top + (ey * scale * i) / steps)
      ctx.globalAlpha = 1
    }
    ctx.drawImage(warped, left, top)
    const url = out.toDataURL('image/png')
    cache.set(key, url)
    return url
  } catch (error) {
    console.warn('Warp preview failed', error)
    return ''
  }
}

const presetKey = (key: string) => `2d:${key}`
const lookKey = (key: string) => `3d:${key}`

/** Thumbnail of a 2D preset: its own name, warped. */
export const warpPresetPreview = (key: string, label: string, warp: WarpSettings) =>
  render(presetKey(key), () => textSource(label), warp, 144, 88)

/** Thumbnail of a 3D look: a gridded "3D" card, turned. */
export const warp3DPreview = (key: string, warp: WarpSettings) =>
  render(lookKey(key), cardSource, warp, 112, 80)

/** Already drawn thumbnails ('' if not yet), so a re-opened panel shows them at once. */
export const cachedWarpPresetPreview = (key: string) => cache.get(presetKey(key)) ?? ''
export const cachedWarp3DPreview = (key: string) => cache.get(lookKey(key)) ?? ''
