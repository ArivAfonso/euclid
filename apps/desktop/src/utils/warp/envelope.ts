/**
 * 2D envelope warps.
 *
 * An envelope maps a point of the element's box, given as normalized
 * (u, v) — 0…1 across the box, v growing downwards, values outside 0…1 for
 * overhanging strokes — to local coordinates (x, y) around the box centre,
 * in the element's own units.
 *
 * `w` is the projective weight of the point: 1 for every envelope except
 * Distort, whose perspective quad needs it for perspective-correct texturing.
 */
import { DEFAULT_CORNERS, DEFAULT_POINTS, WarpSettings } from './settings'

export interface EnvelopePoint {
  x: number
  y: number
  w: number
}

export interface Box {
  width: number
  height: number
}

const TAPER = 0.6

/**
 * Concentric-arc mapping shared by Arch and Circle: the horizontal centre
 * line keeps its length and bends around a circle spanning `span` radians.
 */
const arc = (x0: number, y0: number, width: number, span: number): { x: number; y: number } => {
  if (Math.abs(span) < 1e-4) return { x: x0, y: y0 }
  const radius = width / Math.abs(span)
  const phi = x0 / radius
  if (span > 0) {
    // Centre below: a rainbow, the top line is the outer one
    const r = Math.max(0, radius - y0)
    return { x: r * Math.sin(phi), y: radius - r * Math.cos(phi) }
  }
  // Centre above: a smile, the bottom line is the outer one
  const r = Math.max(0, radius + y0)
  return { x: r * Math.sin(phi), y: -radius + r * Math.cos(phi) }
}

/** Square → quad projective map (Heckbert). Corners tl, tr, br, bl, normalized. */
export const quadMap = (corners: readonly number[], u: number, v: number): { x: number; y: number; w: number } => {
  const [x0, y0, x1, y1, x2, y2, x3, y3] = corners
  const dx1 = x1 - x2, dx2 = x3 - x2, dx3 = x0 - x1 + x2 - x3
  const dy1 = y1 - y2, dy2 = y3 - y2, dy3 = y0 - y1 + y2 - y3
  const den = dx1 * dy2 - dx2 * dy1
  if (Math.abs(den) < 1e-9) {
    // Degenerate quad: bilinear is the best we can do
    const top = { x: x0 + (x1 - x0) * u, y: y0 + (y1 - y0) * u }
    const bottom = { x: x3 + (x2 - x3) * u, y: y3 + (y2 - y3) * u }
    return { x: top.x + (bottom.x - top.x) * v, y: top.y + (bottom.y - top.y) * v, w: 1 }
  }
  const g = (dx3 * dy2 - dx2 * dy3) / den
  const h = (dx1 * dy3 - dx3 * dy1) / den
  const a = x1 - x0 + g * x1, b = x3 - x0 + h * x3
  const d = y1 - y0 + g * y1, e = y3 - y0 + h * y3
  // Keep away from the horizon of crossed / concave quads
  let w = g * u + h * v + 1
  if (Math.abs(w) < 1e-3) w = w < 0 ? -1e-3 : 1e-3
  return { x: (a * u + b * v + x0) / w, y: (d * u + e * v + y0) / w, w }
}

const bernstein = (t: number): [number, number, number, number] => {
  const s = 1 - t
  return [s * s * s, 3 * s * s * t, 3 * s * t * t, t * t * t]
}

/** Bicubic Bézier patch over a 4×4 net (rows from the top), normalized. */
export const patchMap = (points: readonly number[], u: number, v: number): { x: number; y: number } => {
  const bu = bernstein(u), bv = bernstein(v)
  let x = 0, y = 0
  for (let row = 0; row < 4; row++) {
    for (let col = 0; col < 4; col++) {
      const weight = bv[row] * bu[col]
      const i = (row * 4 + col) * 2
      x += weight * points[i]
      y += weight * points[i + 1]
    }
  }
  return { x, y }
}

/**
 * The envelope of `warp` at (u, v) for a box of the given size.
 */
export const envelopePoint = (warp: WarpSettings, u: number, v: number, box: Box): EnvelopePoint => {
  const { width: W, height: H } = box
  // Taper first, like Photoshop's horizontal / vertical distortion
  let nx = 2 * u - 1
  let ny = 2 * v - 1
  if (warp.horizontal) ny *= 1 + (warp.horizontal / 100) * TAPER * nx
  if (warp.vertical) nx *= 1 + (warp.vertical / 100) * TAPER * ny
  u = (nx + 1) / 2
  v = (ny + 1) / 2
  const x0 = (u - 0.5) * W
  const y0 = (v - 0.5) * H
  const b = warp.bend / 100

  switch (warp.kind) {
    case 'arch': {
      const p = arc(x0, y0, W, b * Math.PI)
      return { x: p.x, y: p.y, w: 1 }
    }
    case 'circle': {
      const p = arc(x0, y0, W, b * Math.PI * 2)
      return { x: p.x, y: p.y, w: 1 }
    }
    case 'angle':
      return { x: x0, y: y0 - b * 0.6 * x0, w: 1 }
    case 'rise':
      return { x: x0, y: y0 - b * H * 0.6 * Math.sin((nx * Math.PI) / 2), w: 1 }
    case 'wave':
      return { x: x0, y: y0 - b * H * 0.5 * Math.sin(2 * Math.PI * warp.frequency * (u - 0.5)), w: 1 }
    case 'flag':
      // Fixed at the pole (left), flapping more towards the free end
      return { x: x0, y: y0 - b * H * 0.5 * u * Math.sin(2 * Math.PI * warp.frequency * u), w: 1 }
    case 'arcUpper':
      return { x: x0, y: y0 - (1 - v) * b * H * 0.6 * (1 - nx * nx), w: 1 }
    case 'arcLower':
      return { x: x0, y: y0 + v * b * H * 0.6 * (1 - nx * nx), w: 1 }
    case 'bulge':
      return { x: x0, y: y0 * (1 + b * 0.8 * (1 - nx * nx)), w: 1 }
    case 'inflate': {
      const s = 1 + b * 0.5 * (1 - (nx * nx + ny * ny) / 2)
      return { x: x0 * s, y: y0 * s, w: 1 }
    }
    case 'squeeze':
      return { x: x0 * (1 - b * 0.45 * (1 - ny * ny)), y: y0 * (1 + b * 0.35 * (1 - nx * nx)), w: 1 }
    case 'fisheye': {
      const rho = Math.min(1, Math.hypot(nx, ny) / Math.SQRT2)
      const s = 1 + b * 0.7 * (1 - rho) * (1 - rho)
      return { x: x0 * s, y: y0 * s, w: 1 }
    }
    case 'twist': {
      const rho = Math.min(1, Math.hypot(nx, ny) / Math.SQRT2)
      const alpha = b * Math.PI * 0.75 * (1 - rho) * (1 - rho)
      const cos = Math.cos(alpha), sin = Math.sin(alpha)
      return { x: ((nx * cos - ny * sin) * W) / 2, y: ((nx * sin + ny * cos) * H) / 2, w: 1 }
    }
    case 'distort': {
      const p = quadMap(warp.corners ?? DEFAULT_CORNERS, u, v)
      return { x: (p.x - 0.5) * W, y: (p.y - 0.5) * H, w: p.w }
    }
    case 'custom': {
      const p = patchMap(warp.points ?? DEFAULT_POINTS, u, v)
      return { x: (p.x - 0.5) * W, y: (p.y - 0.5) * H, w: 1 }
    }
    default:
      return { x: x0, y: y0, w: 1 }
  }
}

/** Solve A·x = b in place (Gaussian elimination, partial pivoting). */
const solve = (a: number[][], b: number[]): number[] => {
  const n = b.length
  for (let col = 0; col < n; col++) {
    let pivot = col
    for (let row = col + 1; row < n; row++) {
      if (Math.abs(a[row][col]) > Math.abs(a[pivot][col])) pivot = row
    }
    ;[a[col], a[pivot]] = [a[pivot], a[col]]
    ;[b[col], b[pivot]] = [b[pivot], b[col]]
    const diag = a[col][col] || 1e-12
    for (let row = col + 1; row < n; row++) {
      const f = a[row][col] / diag
      if (!f) continue
      for (let k = col; k < n; k++) a[row][k] -= f * a[col][k]
      b[row] -= f * b[col]
    }
  }
  const x = new Array(n).fill(0)
  for (let row = n - 1; row >= 0; row--) {
    let sum = b[row]
    for (let k = row + 1; k < n; k++) sum -= a[row][k] * x[k]
    x[row] = sum / (a[row][row] || 1e-12)
  }
  return x
}

/**
 * Least-squares 4×4 Bézier net that best reproduces the envelope of `warp`
 * (only its 2D part): turns any preset into an editable Custom shape.
 * The corners are pinned exactly so the outline keeps its ends.
 */
export const fitEnvelopePatch = (warp: WarpSettings, box: Box, samples = 9): number[] => {
  const { width: W, height: H } = box
  const target = (u: number, v: number) => {
    const p = envelopePoint(warp, u, v, box)
    return { x: p.x / W + 0.5, y: p.y / H + 0.5 }
  }
  // Normal equations over the 16 Bernstein products
  const ata = Array.from({ length: 16 }, () => new Array(16).fill(0))
  const atx = new Array(16).fill(0)
  const aty = new Array(16).fill(0)
  for (let j = 0; j < samples; j++) {
    for (let i = 0; i < samples; i++) {
      const u = i / (samples - 1), v = j / (samples - 1)
      const bu = bernstein(u), bv = bernstein(v)
      const basis = new Array(16)
      for (let k = 0; k < 16; k++) basis[k] = bv[Math.floor(k / 4)] * bu[k % 4]
      const p = target(u, v)
      for (let r = 0; r < 16; r++) {
        atx[r] += basis[r] * p.x
        aty[r] += basis[r] * p.y
        for (let c = 0; c < 16; c++) ata[r][c] += basis[r] * basis[c]
      }
    }
  }
  const xs = solve(ata.map((row) => [...row]), atx)
  const ys = solve(ata.map((row) => [...row]), aty)
  const points: number[] = []
  for (let k = 0; k < 16; k++) points.push(xs[k], ys[k])
  // Corners of a Bézier patch lie on it: make them exact
  for (const [k, u, v] of [[0, 0, 0], [3, 1, 0], [12, 0, 1], [15, 1, 1]] as const) {
    const p = target(u, v)
    points[k * 2] = p.x
    points[k * 2 + 1] = p.y
  }
  return points.map((value) => Math.round(value * 1e5) / 1e5)
}
