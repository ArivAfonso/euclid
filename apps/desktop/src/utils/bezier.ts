import type { XY } from 'fabric'

/**
 * Geometry for line-tool polylines and poly-Bezier curves.
 *
 * A poly-Bezier is stored as a flat point list `[A0, H, H, A1, H, H, A2, …]`:
 * anchors sit at every third index and each pair of points between two
 * anchors are that segment's cubic control handles (length is 3n + 1).
 */

/** Where a pointer lands on a path: segment index, its parameter t, the point on it and the distance to it. */
export interface PathHit {
  segment: number
  t: number
  point: XY
  distance: number
}

const copy = (p: XY): XY => ({ x: p.x, y: p.y })

const distance = (a: XY, b: XY) => Math.hypot(a.x - b.x, a.y - b.y)

export const lerp = (a: XY, b: XY, t: number): XY => ({
  x: a.x + (b.x - a.x) * t,
  y: a.y + (b.y - a.y) * t,
})

export const isBezierAnchor = (index: number) => index % 3 === 0

/** A poly-Bezier needs at least one full segment and whole segments only. */
export const isValidBezierLength = (length: number) => length >= 4 && (length - 1) % 3 === 0

export const cubicPoint = (p0: XY, p1: XY, p2: XY, p3: XY, t: number): XY => {
  const mt = 1 - t
  const a = mt * mt * mt, b = 3 * mt * mt * t, c = 3 * mt * t * t, d = t * t * t
  return {
    x: a * p0.x + b * p1.x + c * p2.x + d * p3.x,
    y: a * p0.y + b * p1.y + c * p2.y + d * p3.y,
  }
}

/**
 * de Casteljau split of one cubic at t. Returns the five points that replace
 * the two old handles: `[h1, h2, mid, h3, h4]` — the curve keeps its exact shape.
 */
export const splitCubic = (p0: XY, p1: XY, p2: XY, p3: XY, t: number): XY[] => {
  const a = lerp(p0, p1, t), b = lerp(p1, p2, t), c = lerp(p2, p3, t)
  const d = lerp(a, b, t), e = lerp(b, c, t)
  return [a, d, lerp(d, e, t), e, c]
}

/** Exact cubic equivalent of a quadratic curve. */
export const quadraticToCubic = (p0: XY, p1: XY, p2: XY): XY[] => [
  copy(p0),
  lerp(p0, p1, 2 / 3),
  lerp(p2, p1, 2 / 3),
  copy(p2),
]

/**
 * Turn polyline vertices into a smooth poly-Bezier passing through all of
 * them (Catmull-Rom tangents). A 2-point line stays visually straight.
 */
export const smoothPolyline = (anchors: XY[]): XY[] => {
  if (anchors.length < 2) return anchors.map(copy)
  const result = [copy(anchors[0])]
  for (let i = 0; i < anchors.length - 1; i++) {
    const prev = anchors[i - 1] ?? anchors[i]
    const from = anchors[i]
    const to = anchors[i + 1]
    const next = anchors[i + 2] ?? to
    result.push(
      { x: from.x + (to.x - prev.x) / 6, y: from.y + (to.y - prev.y) / 6 },
      { x: to.x - (next.x - from.x) / 6, y: to.y - (next.y - from.y) / 6 },
      copy(to),
    )
  }
  return result
}

/** Anchor points of a poly-Bezier (drops the handles). */
export const bezierAnchors = (points: XY[]): XY[] => points.filter((_, i) => isBezierAnchor(i)).map(copy)

export const nearestOnPolyline = (points: XY[], target: XY): PathHit | null => {
  let best: PathHit | null = null
  for (let i = 0; i < points.length - 1; i++) {
    const a = points[i], b = points[i + 1]
    const dx = b.x - a.x, dy = b.y - a.y
    const lengthSq = dx * dx + dy * dy
    const t = lengthSq === 0 ? 0 : Math.min(1, Math.max(0, ((target.x - a.x) * dx + (target.y - a.y) * dy) / lengthSq))
    const point = lerp(a, b, t)
    const d = distance(point, target)
    if (!best || d < best.distance) best = { segment: i, t, point, distance: d }
  }
  return best
}

export const nearestOnBezier = (points: XY[], target: XY): PathHit | null => {
  if (!isValidBezierLength(points.length)) return null
  const samples = 48
  let best: PathHit | null = null
  for (let segment = 0; segment * 3 + 3 < points.length; segment++) {
    const [p0, p1, p2, p3] = points.slice(segment * 3, segment * 3 + 4)
    const at = (t: number): PathHit => {
      const point = cubicPoint(p0, p1, p2, p3, t)
      return { segment, t, point, distance: distance(point, target) }
    }
    // Coarse sampling, then narrow the bracket around the closest sample
    let local = at(0)
    for (let i = 1; i <= samples; i++) {
      const hit = at(i / samples)
      if (hit.distance < local.distance) local = hit
    }
    let step = 1 / samples
    while (step > 1e-4) {
      step /= 2
      const left = at(Math.max(0, local.t - step))
      const right = at(Math.min(1, local.t + step))
      if (left.distance < local.distance) local = left
      if (right.distance < local.distance) local = right
    }
    if (!best || local.distance < best.distance) best = local
  }
  return best
}

/** Insert a vertex on polyline segment `segment` at parameter t. */
export const insertPolylinePoint = (points: XY[], segment: number, t: number): XY[] => [
  ...points.slice(0, segment + 1).map(copy),
  lerp(points[segment], points[segment + 1], t),
  ...points.slice(segment + 1).map(copy),
]

/** Split Bezier segment `segment` at t, adding an anchor without changing the curve's shape. */
export const insertBezierPoint = (points: XY[], segment: number, t: number): XY[] => {
  const start = segment * 3
  const [p0, p1, p2, p3] = points.slice(start, start + 4)
  return [
    ...points.slice(0, start + 1).map(copy),
    ...splitCubic(p0, p1, p2, p3, t),
    ...points.slice(start + 3).map(copy),
  ]
}

/*
 * Elbowed lines: vertices of a route made only of horizontal and vertical
 * runs that alternate direction (a run may have zero length), drawn with
 * rounded corners.
 */

/**
 * Direction of every run of an elbow route (true = horizontal). Runs
 * alternate, so the first run with a length decides all of them.
 */
export const elbowAxes = (points: XY[]): boolean[] => {
  const count = Math.max(points.length - 1, 0)
  let firstHorizontal = true
  for (let i = 0; i < count; i++) {
    const dx = Math.abs(points[i + 1].x - points[i].x)
    const dy = Math.abs(points[i + 1].y - points[i].y)
    if (dx < 1e-9 && dy < 1e-9) continue
    firstHorizontal = (dx >= dy) === (i % 2 === 0)
    break
  }
  return Array.from({ length: count }, (_, i) => (i % 2 === 0) === firstHorizontal)
}

/**
 * Orthogonal route through `anchors`: horizontal then vertical between each
 * pair, with zero-length interior runs folded away (so straight stretches
 * stay one run). Always keeps at least three points so both ends have a run.
 */
export const elbowRoute = (anchors: XY[]): XY[] => {
  if (anchors.length < 2) return anchors.map(copy)
  const route: XY[] = [copy(anchors[0])]
  for (let i = 1; i < anchors.length; i++) {
    route.push({ x: anchors[i].x, y: anchors[i - 1].y }, copy(anchors[i]))
  }
  return foldElbow(route)
}

/**
 * Drop interior zero-length runs: each one sits between two parallel runs on
 * the same line, which merge into one (removing a bend). Ends and at least
 * three points are kept.
 */
export const foldElbow = (points: XY[]): XY[] => {
  const route = points.map(copy)
  for (let i = 1; i < route.length - 2;) {
    const zero = Math.abs(route[i].x - route[i + 1].x) < 1e-6 && Math.abs(route[i].y - route[i + 1].y) < 1e-6
    if (zero && route.length > 3) route.splice(i, 2)
    else i++
  }
  return route
}

/**
 * Before dragging the end run `run` sideways, add a bend so the line's end
 * stays put: a short stub stays at the end, a new (zero-length, for now)
 * perpendicular run follows, and the rest of the run is what moves.
 * Returns the new points and the index the dragged run now has.
 */
export const addElbowEndBend = (points: XY[], run: number, stub: number): { points: XY[]; run: number } => {
  const last = points.length - 1
  if (run === 0) {
    const end = points[0], next = points[1]
    const length = distance(end, next)
    const corner = length > 0 ? lerp(end, next, Math.min(stub, length / 2) / length) : copy(end)
    return { points: [copy(end), corner, copy(corner), ...points.slice(1).map(copy)], run: 2 }
  }
  if (run === last - 1) {
    const end = points[last], prev = points[last - 1]
    const length = distance(end, prev)
    const corner = length > 0 ? lerp(end, prev, Math.min(stub, length / 2) / length) : copy(end)
    return { points: [...points.slice(0, last).map(copy), corner, copy(corner), copy(end)], run }
  }
  return { points: points.map(copy), run }
}

export type ElbowCommand =
  | { type: 'M' | 'L'; to: XY }
  | { type: 'Q'; control: XY; to: XY }

export type ElbowJoin = 'round' | 'miter' | 'bevel'

/**
 * Drawing commands for an elbow route. Corners are rounded to `radius` (shrunk
 * to fit short runs), left sharp (`miter`) or cut off with a straight chamfer (`bevel`).
 */
export const elbowPath = (points: XY[], radius: number, join: ElbowJoin = 'round'): ElbowCommand[] => {
  if (!points.length) return []
  const commands: ElbowCommand[] = [{ type: 'M', to: copy(points[0]) }]
  for (let i = 1; i < points.length - 1; i++) {
    const prev = points[i - 1], corner = points[i], next = points[i + 1]
    const inLength = distance(prev, corner), outLength = distance(corner, next)
    const r = join === 'miter' ? 0 : Math.min(radius, inLength / 2, outLength / 2)
    if (r <= 0) {
      commands.push({ type: 'L', to: copy(corner) })
      continue
    }
    const start = lerp(corner, prev, r / inLength), end = lerp(corner, next, r / outLength)
    commands.push(
      { type: 'L', to: start },
      join === 'bevel' ? { type: 'L', to: end } : { type: 'Q', control: copy(corner), to: end },
    )
  }
  if (points.length > 1) commands.push({ type: 'L', to: copy(points[points.length - 1]) })
  return commands
}

/** Remove an interior polyline vertex (endpoints stay). */
export const removePolylinePoint = (points: XY[], index: number): XY[] | null => {
  if (points.length <= 2 || index <= 0 || index >= points.length - 1) return null
  return points.filter((_, i) => i !== index).map(copy)
}

/**
 * Remove an interior Bezier anchor, joining its two segments with the
 * outer handles of each.
 */
export const removeBezierAnchor = (points: XY[], index: number): XY[] | null => {
  if (!isBezierAnchor(index) || index <= 0 || index >= points.length - 1) return null
  return points.filter((_, i) => i < index - 1 || i > index + 1).map(copy)
}
