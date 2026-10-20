import type { XY } from 'fabric'
import type { ColorStop } from '@/types/elements'

/**
 * On-canvas gradient geometry for the page background.
 *
 * Positions are stored as fractions of the page (0–1 on each axis) so the
 * gradient follows the page when it is resized; all maths happens in pixels
 * (`width` × `height`) so angles and perpendicular axes stay true.
 */
export type GradientKind = 'linear' | 'radial' | 'conic'

/** Linear: colour runs from `start` to `end`. */
export interface LinearGeometry { start: XY; end: XY }
/** Radial: ellipse around `center`; `a` ends the main axis (stops run along it), `b` the perpendicular one. */
export interface RadialGeometry { center: XY; a: XY; b: XY }
/** Angular (conic): sweeps around `center`, starting in the direction of `handle`. */
export interface ConicGeometry { center: XY; handle: XY }

export interface GradientGeometryMap {
  linear?: LinearGeometry
  radial?: RadialGeometry
  conic?: ConicGeometry
}
export type GradientGeometry = LinearGeometry | RadialGeometry | ConicGeometry

export interface PageSize { width: number; height: number }

const TAU = Math.PI * 2

export const toPx = (p: XY, { width, height }: PageSize): XY => ({ x: p.x * width, y: p.y * height })
export const toFraction = (p: XY, { width, height }: PageSize): XY => ({ x: p.x / width, y: p.y / height })

const sub = (a: XY, b: XY): XY => ({ x: a.x - b.x, y: a.y - b.y })
const add = (a: XY, b: XY): XY => ({ x: a.x + b.x, y: a.y + b.y })
const scale = (a: XY, k: number): XY => ({ x: a.x * k, y: a.y * k })
const length = (a: XY) => Math.hypot(a.x, a.y)
const dot = (a: XY, b: XY) => a.x * b.x + a.y * b.y
/** Perpendicular, turned 90° clockwise on screen (y points down). */
const perp = (a: XY): XY => ({ x: -a.y, y: a.x })
const unit = (a: XY): XY => {
  const l = length(a)
  return l > 1e-9 ? scale(a, 1 / l) : { x: 1, y: 0 }
}

/** Matches the old defaults: a horizontal linear gradient, a circle of half the page height. */
export const defaultGeometry = (kind: GradientKind, page: PageSize): GradientGeometry => {
  const { width, height } = page
  if (kind === 'linear') return { start: { x: 0, y: 0.5 }, end: { x: 1, y: 0.5 } }
  if (kind === 'radial') {
    const r = height / 2
    return { center: { x: 0.5, y: 0.5 }, a: { x: 0.5 + r / width, y: 0.5 }, b: { x: 0.5, y: 0.5 + r / height } }
  }
  const r = Math.min(width, height) * 0.3
  return { center: { x: 0.5, y: 0.5 }, handle: { x: 0.5, y: 0.5 - r / height } }
}

/** Fabric `Gradient` options for a geometry on a page (coords in the page's own pixels). */
export const gradientOptions = (kind: GradientKind, geometry: GradientGeometry, page: PageSize, colorStops: ColorStop[]) => {
  if (kind === 'linear') {
    const { start, end } = geometry as LinearGeometry
    const s = toPx(start, page), e = toPx(end, page)
    return { type: 'linear', colorStops, coords: { x1: s.x, y1: s.y, x2: e.x, y2: e.y } }
  }
  if (kind === 'radial') {
    const { center, a, b } = geometry as RadialGeometry
    const c = toPx(center, page)
    // Unit circle → ellipse with axes u, v (kept at least 1px so the transform stays invertible)
    const u = sub(toPx(a, page), c), v = sub(toPx(b, page), c)
    const uu = length(u) < 1 ? { x: 1, y: 0 } : u
    const vv = length(v) < 1 ? perp(unit(uu)) : v
    return {
      type: 'radial',
      colorStops,
      coords: { x1: 0, y1: 0, r1: 0, x2: 0, y2: 0, r2: 1 },
      gradientTransform: [uu.x, uu.y, vv.x, vv.y, c.x, c.y],
    }
  }
  const { center, handle } = geometry as ConicGeometry
  const c = toPx(center, page)
  const d = sub(toPx(handle, page), c)
  const dd = length(d) < 1 ? { x: 1, y: 0 } : d
  // Rotation (and harmless scale) towards the handle: the sweep starts there
  return {
    type: 'conic',
    colorStops,
    coords: { x1: 0, y1: 0, x2: 0, y2: 0 },
    gradientTransform: [dd.x, dd.y, -dd.y, dd.x, c.x, c.y],
  }
}

/* ── Rotation (sidebar Angle slider) ── */

const normaliseDeg = (deg: number) => ((Math.round(deg) % 360) + 360) % 360

const rotateAround = (p: XY, pivot: XY, rad: number): XY => {
  const d = sub(p, pivot)
  return add(pivot, { x: d.x * Math.cos(rad) - d.y * Math.sin(rad), y: d.x * Math.sin(rad) + d.y * Math.cos(rad) })
}

/** Direction of a linear / angular gradient in degrees (0 = towards the right, clockwise). */
export const gradientAngle = (kind: GradientKind, geometry: GradientGeometry, page: PageSize): number => {
  const [from, to] = kind === 'linear'
    ? [(geometry as LinearGeometry).start, (geometry as LinearGeometry).end]
    : kind === 'conic'
      ? [(geometry as ConicGeometry).center, (geometry as ConicGeometry).handle]
      : [(geometry as RadialGeometry).center, (geometry as RadialGeometry).a]
  const d = sub(toPx(to, page), toPx(from, page))
  return normaliseDeg((Math.atan2(d.y, d.x) * 180) / Math.PI)
}

/** Turn a gradient to `deg` (linear around its middle, the others around their centre). */
export const setGradientAngle = (kind: GradientKind, geometry: GradientGeometry, page: PageSize, deg: number): GradientGeometry => {
  const rad = ((deg - gradientAngle(kind, geometry, page)) * Math.PI) / 180
  const turn = (p: XY, pivot: XY) => toFraction(rotateAround(toPx(p, page), pivot, rad), page)
  if (kind === 'linear') {
    const { start, end } = geometry as LinearGeometry
    const mid = scale(add(toPx(start, page), toPx(end, page)), 0.5)
    return { start: turn(start, mid), end: turn(end, mid) }
  }
  if (kind === 'radial') {
    const { center, a, b } = geometry as RadialGeometry
    const c = toPx(center, page)
    return { center, a: turn(a, c), b: turn(b, c) }
  }
  const { center, handle } = geometry as ConicGeometry
  return { center, handle: turn(handle, toPx(center, page)) }
}

/* ── Overlay handles ── */

export type HandleId = 'start' | 'end' | 'center' | 'a' | 'b' | 'handle'

/** The geometry handles of a gradient, in page pixels. */
export const geometryHandles = (kind: GradientKind, geometry: GradientGeometry, page: PageSize): { id: HandleId; point: XY }[] => {
  if (kind === 'linear') {
    const { start, end } = geometry as LinearGeometry
    return [{ id: 'start', point: toPx(start, page) }, { id: 'end', point: toPx(end, page) }]
  }
  if (kind === 'radial') {
    const { center, a, b } = geometry as RadialGeometry
    return [{ id: 'center', point: toPx(center, page) }, { id: 'a', point: toPx(a, page) }, { id: 'b', point: toPx(b, page) }]
  }
  const { center, handle } = geometry as ConicGeometry
  return [{ id: 'center', point: toPx(center, page) }, { id: 'handle', point: toPx(handle, page) }]
}

/** Where a colour stop at `offset` sits, in page pixels. */
export const stopPosition = (kind: GradientKind, geometry: GradientGeometry, page: PageSize, offset: number): XY => {
  if (kind === 'conic') {
    const { center, handle } = geometry as ConicGeometry
    const c = toPx(center, page), d = sub(toPx(handle, page), c)
    const angle = Math.atan2(d.y, d.x) + offset * TAU
    return add(c, scale({ x: Math.cos(angle), y: Math.sin(angle) }, length(d)))
  }
  const [from, to] = kind === 'linear'
    ? [(geometry as LinearGeometry).start, (geometry as LinearGeometry).end]
    : [(geometry as RadialGeometry).center, (geometry as RadialGeometry).a]
  const f = toPx(from, page), t = toPx(to, page)
  return add(f, scale(sub(t, f), offset))
}

/** Offset (0–1) of the stop position nearest to a pointer (page pixels). */
export const offsetAtPointer = (kind: GradientKind, geometry: GradientGeometry, page: PageSize, pointer: XY): number => {
  if (kind === 'conic') {
    const { center, handle } = geometry as ConicGeometry
    const c = toPx(center, page), d = sub(toPx(handle, page), c), p = sub(pointer, c)
    const turn = (Math.atan2(p.y, p.x) - Math.atan2(d.y, d.x)) / TAU
    return ((turn % 1) + 1) % 1
  }
  const [from, to] = kind === 'linear'
    ? [(geometry as LinearGeometry).start, (geometry as LinearGeometry).end]
    : [(geometry as RadialGeometry).center, (geometry as RadialGeometry).a]
  const f = toPx(from, page), axis = sub(toPx(to, page), f)
  const lengthSq = dot(axis, axis)
  if (lengthSq < 1e-9) return 0
  return Math.min(1, Math.max(0, dot(sub(pointer, f), axis) / lengthSq))
}

/** Move one geometry handle to a pointer (page pixels). */
export const moveHandle = (kind: GradientKind, geometry: GradientGeometry, page: PageSize, id: HandleId, pointer: XY): GradientGeometry => {
  const p = toFraction(pointer, page)
  if (kind === 'linear') {
    const g = geometry as LinearGeometry
    return id === 'start' ? { ...g, start: p } : { ...g, end: p }
  }
  if (kind === 'conic') {
    const g = geometry as ConicGeometry
    if (id === 'center') {
      const shift = sub(p, g.center)
      return { center: p, handle: add(g.handle, shift) }
    }
    return { ...g, handle: p }
  }
  const g = geometry as RadialGeometry
  if (id === 'center') {
    const shift = sub(p, g.center)
    return { center: p, a: add(g.a, shift), b: add(g.b, shift) }
  }
  const c = toPx(g.center, page)
  const u = sub(toPx(g.a, page), c), v = sub(toPx(g.b, page), c)
  if (id === 'a') {
    // Main axis follows the pointer; the other axis stays perpendicular with its length
    const nu = sub(pointer, c)
    const side = Math.sign(dot(v, perp(u))) || 1
    const nv = scale(perp(unit(nu)), side * length(v))
    return { center: g.center, a: p, b: toFraction(add(c, nv), page) }
  }
  // Width of the ellipse: distance along the perpendicular axis
  const axis = perp(unit(u))
  const nv = scale(axis, dot(sub(pointer, c), axis))
  return { ...g, b: toFraction(add(c, nv), page) }
}
