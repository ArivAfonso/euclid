import type { XY } from 'fabric'
import { lerp, nearestOnBezier, nearestOnPolyline, splitCubic } from './bezier'

/**
 * Editable model of a shape's outline, used by "Edit points".
 *
 * A path is split into contours (one per `M … Z` subpath). Each contour has
 * anchors and the segments between them: `segments[i]` runs from `anchors[i]`
 * to the next anchor (wrapping to the first one on a closed contour) and is
 * straight unless it has cubic handles `c1` / `c2`.
 */
export interface OutlineSegment {
  c1?: XY
  c2?: XY
}

export interface Contour {
  anchors: XY[]
  segments: OutlineSegment[]
  closed: boolean
}

/** Fabric's simplified path commands (`makePathSimpler` output): M, L, C, Q, Z. */
type PathCommand = (string | number)[]

/** Where a pointer lands on an outline. */
export interface OutlineHit {
  contour: number
  segment: number
  t: number
  distance: number
}

const copy = (p: XY): XY => ({ x: p.x, y: p.y })
const same = (a: XY, b: XY) => Math.abs(a.x - b.x) < 1e-6 && Math.abs(a.y - b.y) < 1e-6

export const segmentEnd = (contour: Contour, segment: number) =>
  contour.anchors[(segment + 1) % contour.anchors.length]

export const pathToContours = (path: PathCommand[]): Contour[] => {
  const contours: Contour[] = []
  let current: Contour | null = null
  let last: XY = { x: 0, y: 0 }
  const ensure = () => {
    if (!current) {
      // Drawing on after a Z (or with no M) continues from the last point
      current = { anchors: [copy(last)], segments: [], closed: false }
      contours.push(current)
    }
    return current
  }
  for (const command of path) {
    const [type, ...args] = command as [string, ...number[]]
    if (type === 'M') {
      last = { x: args[0], y: args[1] }
      current = { anchors: [copy(last)], segments: [], closed: false }
      contours.push(current)
    } else if (type === 'L') {
      const contour = ensure()
      last = { x: args[0], y: args[1] }
      contour.segments.push({})
      contour.anchors.push(copy(last))
    } else if (type === 'C') {
      const contour = ensure()
      contour.segments.push({ c1: { x: args[0], y: args[1] }, c2: { x: args[2], y: args[3] } })
      last = { x: args[4], y: args[5] }
      contour.anchors.push(copy(last))
    } else if (type === 'Q') {
      // Exact cubic equivalent of the quadratic
      const contour = ensure()
      const control = { x: args[0], y: args[1] }
      const to = { x: args[2], y: args[3] }
      contour.segments.push({ c1: lerp(last, control, 2 / 3), c2: lerp(to, control, 2 / 3) })
      last = to
      contour.anchors.push(copy(last))
    } else if (type === 'Z' || type === 'z') {
      const contour: Contour | null = current
      if (contour) {
        contour.closed = true
        const { anchors, segments } = contour
        // A last segment that already returns to the start closes the contour itself
        if (anchors.length > 1 && same(anchors[anchors.length - 1], anchors[0])) anchors.pop()
        else segments.push({})
        last = copy(anchors[0])
      }
      current = null
    }
  }
  // Single points (e.g. a stray M) cannot be edited
  return contours.filter((contour) => contour.anchors.length > 1)
}

export const contoursToPath = (contours: Contour[]): PathCommand[] => {
  const path: PathCommand[] = []
  for (const contour of contours) {
    const { anchors, segments, closed } = contour
    path.push(['M', anchors[0].x, anchors[0].y])
    segments.forEach((segment, i) => {
      const to = segmentEnd(contour, i)
      if (segment.c1 && segment.c2) path.push(['C', segment.c1.x, segment.c1.y, segment.c2.x, segment.c2.y, to.x, to.y])
      else path.push(['L', to.x, to.y])
    })
    if (closed) path.push(['Z'])
  }
  return path
}

const cloneContours = (contours: Contour[]): Contour[] => contours.map((contour) => ({
  closed: contour.closed,
  anchors: contour.anchors.map(copy),
  segments: contour.segments.map((segment) => (segment.c1 && segment.c2 ? { c1: copy(segment.c1), c2: copy(segment.c2) } : {})),
}))

/** Apply `map` to every point (anchors and handles), e.g. to move contours to screen space. */
export const mapContours = (contours: Contour[], map: (point: XY) => XY): Contour[] => contours.map((contour) => ({
  closed: contour.closed,
  anchors: contour.anchors.map(map),
  segments: contour.segments.map((segment) => (segment.c1 && segment.c2 ? { c1: map(segment.c1), c2: map(segment.c2) } : {})),
}))

export const nearestOnContours = (contours: Contour[], target: XY): OutlineHit | null => {
  let best: OutlineHit | null = null
  contours.forEach((contour, c) => {
    contour.segments.forEach((segment, s) => {
      const from = contour.anchors[s], to = segmentEnd(contour, s)
      const hit = segment.c1 && segment.c2
        ? nearestOnBezier([from, segment.c1, segment.c2, to], target)
        : nearestOnPolyline([from, to], target)
      if (hit && (!best || hit.distance < best.distance)) best = { contour: c, segment: s, t: hit.t, distance: hit.distance }
    })
  })
  return best
}

/** Add an anchor on a segment at t; a curved segment is split without changing its shape. */
export const insertOutlinePoint = (contours: Contour[], c: number, s: number, t: number): Contour[] => {
  const result = cloneContours(contours)
  const contour = result[c]
  const segment = contour.segments[s]
  const from = contour.anchors[s], to = segmentEnd(contour, s)
  if (segment.c1 && segment.c2) {
    const [h1, h2, mid, h3, h4] = splitCubic(from, segment.c1, segment.c2, to, t)
    contour.segments.splice(s, 1, { c1: h1, c2: h2 }, { c1: h3, c2: h4 })
    contour.anchors.splice(s + 1, 0, mid)
  } else {
    contour.segments.splice(s, 1, {}, {})
    contour.anchors.splice(s + 1, 0, lerp(from, to, t))
  }
  return result
}

/**
 * Remove an anchor, joining its two segments (keeping their outer handles).
 * A closed contour keeps at least 3 anchors; an open one keeps its ends.
 */
export const removeOutlinePoint = (contours: Contour[], c: number, a: number): Contour[] | null => {
  const result = cloneContours(contours)
  const contour = result[c]
  const n = contour.anchors.length
  if (contour.closed ? n <= 3 : (n <= 2 || a <= 0 || a >= n - 1)) return null
  const previous = (a - 1 + n) % n
  const incoming = contour.segments[previous], outgoing = contour.segments[a]
  contour.segments[previous] = incoming.c1 || outgoing.c2
    ? { c1: incoming.c1 ?? copy(contour.anchors[previous]), c2: outgoing.c2 ?? copy(segmentEnd(contour, a)) }
    : {}
  contour.segments.splice(a, 1)
  contour.anchors.splice(a, 1)
  return result
}

export const hasCurvedSegments = (contours: Contour[]) =>
  contours.some((contour) => contour.segments.some((segment) => segment.c1 && segment.c2))

/**
 * `straight`: drop every handle. `curved`: give each straight segment smooth
 * (Catmull-Rom) handles through the existing anchors; curves already there stay.
 */
export const setOutlineEdges = (contours: Contour[], edges: 'straight' | 'curved'): Contour[] => {
  const result = cloneContours(contours)
  for (const contour of result) {
    const { anchors, closed } = contour
    const n = anchors.length
    const at = (i: number) => (closed ? anchors[(i + n) % n] : anchors[Math.min(Math.max(i, 0), n - 1)])
    contour.segments = contour.segments.map((segment, i) => {
      if (edges === 'straight') return {}
      if (segment.c1 && segment.c2) return segment
      const prev = at(i - 1), from = at(i), to = at(i + 1), next = at(i + 2)
      return {
        c1: { x: from.x + (to.x - prev.x) / 6, y: from.y + (to.y - prev.y) / 6 },
        c2: { x: to.x - (next.x - from.x) / 6, y: to.y - (next.y - from.y) / 6 },
      }
    })
  }
  return result
}
