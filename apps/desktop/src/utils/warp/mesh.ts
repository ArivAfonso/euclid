/**
 * Warp geometry: the full pipeline (envelope → 3D stage) sampled on a grid.
 *
 * Coordinates produced here are "raw": local units around the unwarped box
 * centre. The element itself is re-centred on the warped bounds, so callers
 * subtract `WarpGeometry.offset` to get the element's local coordinates.
 */
import { Box, envelopePoint } from './envelope'
import { SpaceFrame, SpacePoint, cullsBackFaces, spaceFrame, spacePoint } from './space'
import { WarpSettings, has3D, hasDepth, isEnvelopeIdentity, isWarpActive, normalizeWarp } from './settings'

export interface Bounds {
  x0: number
  y0: number
  x1: number
  y1: number
}

export interface WarpGeometry {
  /** Warped box (u, v in 0…1), raw coordinates. */
  content: Bounds
  /** Content plus extrusion: what the element's bounding box becomes. */
  bounds: Bounds
  /** Centre of `bounds`; raw − offset = element local coordinates. */
  offset: { x: number; y: number }
  width: number
  height: number
  /** Extrusion vector in local units (towards the back). */
  extrude: { x: number; y: number }
}

export interface WarpMesh {
  /** Vertex grid size (columns × rows of vertices). */
  columns: number
  rows: number
  /** Per vertex: texture coordinates over the source (0…1 incl. margins). */
  uv: Float32Array
  /** Per vertex: raw warped position. */
  position: Float32Array
  /** Per vertex: projective weight (perspective-correct texturing). */
  weight: Float32Array
  /** Per vertex: shading factor. */
  light: Float32Array
  /** Triangles (back faces of closed surfaces removed). */
  indices: Uint16Array
  /** Raw bounds of every vertex, margins included. */
  bounds: Bounds
  /** Some vertex is shaded. */
  shaded: boolean
}

/** Maps a normalized box point through the whole pipeline. */
export type WarpMapper = (u: number, v: number) => SpacePoint

export const createWarpMapper = (warp: WarpSettings, box: Box): WarpMapper => {
  const identity = isEnvelopeIdentity(warp)
  const frame: SpaceFrame | null = has3D(warp) ? spaceFrame(warp, box) : null
  return (u, v) => {
    const flat = identity
      ? { x: (u - 0.5) * box.width, y: (v - 0.5) * box.height, w: 1 }
      : envelopePoint(warp, u, v, box)
    if (!frame) return { x: flat.x, y: flat.y, z: 0, w: flat.w, light: 1 }
    const p = spacePoint(frame, flat.x, flat.y)
    return { ...p, w: p.w * flat.w }
  }
}

const emptyBounds = (): Bounds => ({ x0: Infinity, y0: Infinity, x1: -Infinity, y1: -Infinity })

const grow = (bounds: Bounds, x: number, y: number) => {
  if (x < bounds.x0) bounds.x0 = x
  if (x > bounds.x1) bounds.x1 = x
  if (y < bounds.y0) bounds.y0 = y
  if (y > bounds.y1) bounds.y1 = y
}

/** Extrusion vector for a box (depth is a % of the shorter side). */
export const extrusionVector = (warp: WarpSettings, box: Box) => {
  if (!hasDepth(warp)) return { x: 0, y: 0 }
  const length = (warp.depth / 100) * Math.max(1, Math.min(box.width, box.height))
  const angle = (warp.depthAngle * Math.PI) / 180
  return { x: Math.cos(angle) * length, y: Math.sin(angle) * length }
}

const STRONG_KINDS = new Set(['circle', 'twist', 'fisheye', 'wave', 'flag', 'custom', 'arch', 'inflate'])

/** Grid density for a warp: enough segments to keep curves smooth. */
export const meshDensity = (warp: WarpSettings, box: Box, maxCells = 6000) => {
  let base = isEnvelopeIdentity(warp) ? 8 : 24
  if (STRONG_KINDS.has(warp.kind)) base = 40
  if (warp.kind === 'distort') base = 12
  if (has3D(warp)) base = Math.max(base, warp.surface === 'plane' ? 16 : 48)
  const aspect = Math.max(box.width, 1) / Math.max(box.height, 1)
  let columns = Math.round(base * Math.sqrt(aspect))
  let rows = Math.round(base / Math.sqrt(aspect))
  if (warp.kind === 'wave' || warp.kind === 'flag') columns = Math.max(columns, Math.ceil(16 * warp.frequency))
  if (warp.kind === 'circle') columns = Math.max(columns, 72)
  columns = Math.min(160, Math.max(4, columns))
  rows = Math.min(96, Math.max(4, rows))
  if (columns * rows > maxCells) {
    const k = Math.sqrt(maxCells / (columns * rows))
    columns = Math.max(4, Math.floor(columns * k))
    rows = Math.max(4, Math.floor(rows * k))
  }
  return { columns, rows }
}

/** Bounding box of the warped element (sampled on the mesh grid). */
export const computeWarpGeometry = (warp: WarpSettings, box: Box): WarpGeometry => {
  const map = createWarpMapper(warp, box)
  const { columns, rows } = meshDensity(warp, box)
  const content = emptyBounds()
  for (let j = 0; j <= rows; j++) {
    for (let i = 0; i <= columns; i++) {
      const p = map(i / columns, j / rows)
      grow(content, p.x, p.y)
    }
  }
  if (!Number.isFinite(content.x0)) {
    content.x0 = -box.width / 2
    content.x1 = box.width / 2
    content.y0 = -box.height / 2
    content.y1 = box.height / 2
  }
  const extrude = extrusionVector(warp, box)
  const bounds: Bounds = {
    x0: Math.min(content.x0, content.x0 + extrude.x),
    y0: Math.min(content.y0, content.y0 + extrude.y),
    x1: Math.max(content.x1, content.x1 + extrude.x),
    y1: Math.max(content.y1, content.y1 + extrude.y),
  }
  return {
    content,
    bounds,
    offset: { x: (bounds.x0 + bounds.x1) / 2, y: (bounds.y0 + bounds.y1) / 2 },
    width: Math.max(1, bounds.x1 - bounds.x0),
    height: Math.max(1, bounds.y1 - bounds.y0),
    extrude,
  }
}

/**
 * Unscaled bounding size of an element whose (serialized) warp is `warp`,
 * or null when the warp changes nothing.
 */
export const warpedBoxSize = (width: number, height: number, warp?: Partial<WarpSettings> | null) => {
  if (!warp || !(width > 0) || !(height > 0)) return null
  const settings = normalizeWarp(warp)
  if (!isWarpActive(settings)) return null
  const geometry = computeWarpGeometry(settings, { width, height })
  return { width: geometry.width, height: geometry.height }
}

/** Grid stops along one axis: the margin, then the box in `count` segments, then the margin. */
const stops = (count: number, margin: number) => {
  const values = [] as number[]
  if (margin > 0) values.push(-margin)
  for (let i = 0; i <= count; i++) values.push(i / count)
  if (margin > 0) values.push(1 + margin)
  return values
}

/**
 * Sample the warp on a grid covering the box plus a margin (normalized:
 * `marginU` = margin / width) so strokes and glyph overhangs warp along.
 */
export const buildWarpMesh = (
  warp: WarpSettings,
  box: Box,
  marginU: number,
  marginV: number,
  maxCells?: number,
): WarpMesh => {
  const map = createWarpMapper(warp, box)
  const { columns, rows } = meshDensity(warp, box, maxCells)
  const us = stops(columns, marginU)
  const vs = stops(rows, marginV)
  const nu = us.length, nv = vs.length
  const count = nu * nv
  const uv = new Float32Array(count * 2)
  const position = new Float32Array(count * 2)
  const weight = new Float32Array(count)
  const light = new Float32Array(count)
  const bounds = emptyBounds()
  let shaded = false
  const spanU = 1 + 2 * marginU, spanV = 1 + 2 * marginV
  for (let j = 0; j < nv; j++) {
    for (let i = 0; i < nu; i++) {
      const k = j * nu + i
      const p = map(us[i], vs[j])
      uv[k * 2] = (us[i] + marginU) / spanU
      uv[k * 2 + 1] = (vs[j] + marginV) / spanV
      position[k * 2] = p.x
      position[k * 2 + 1] = p.y
      weight[k] = p.w
      light[k] = p.light
      if (p.light !== 1) shaded = true
      grow(bounds, p.x, p.y)
    }
  }

  const cull = has3D(warp) && cullsBackFaces(warp, spaceFrame(warp, box))
  const triangles: number[] = []
  const front = (a: number, b: number, c: number) => {
    if (!cull) return true
    const ax = position[a * 2], ay = position[a * 2 + 1]
    const area = (position[b * 2] - ax) * (position[c * 2 + 1] - ay) - (position[c * 2] - ax) * (position[b * 2 + 1] - ay)
    // Grid triangles are counter-clockwise in (u, v) with y down
    return area > 0
  }
  for (let j = 0; j < nv - 1; j++) {
    for (let i = 0; i < nu - 1; i++) {
      const a = j * nu + i, b = a + 1, c = a + nu, d = c + 1
      if (front(a, b, c)) triangles.push(a, b, c)
      if (front(b, d, c)) triangles.push(b, d, c)
    }
  }
  return { columns: nu, rows: nv, uv, position, weight, light, indices: new Uint16Array(triangles), bounds, shaded }
}
