import { describe, expect, it } from 'vitest'
import {
  addElbowEndBend, bezierAnchors, cubicPoint, elbowAxes, elbowPath, elbowRoute, foldElbow, insertBezierPoint, insertPolylinePoint, isValidBezierLength,
  nearestOnBezier, nearestOnPolyline, quadraticToCubic, removeBezierAnchor, removePolylinePoint,
  smoothPolyline, splitCubic,
} from '../bezier'

const close = (a: { x: number; y: number }, b: { x: number; y: number }) => {
  expect(a.x).toBeCloseTo(b.x, 6)
  expect(a.y).toBeCloseTo(b.y, 6)
}

describe('bezier geometry', () => {
  const curve = [{ x: 0, y: 0 }, { x: 60, y: -100 }, { x: 140, y: 100 }, { x: 200, y: 0 }]

  it('splits a cubic without changing its shape', () => {
    const [h1, h2, mid, h3, h4] = splitCubic(curve[0], curve[1], curve[2], curve[3], 0.3)
    close(mid, cubicPoint(curve[0], curve[1], curve[2], curve[3], 0.3))
    for (const t of [0.25, 0.5, 0.75]) {
      close(cubicPoint(curve[0], h1, h2, mid, t), cubicPoint(curve[0], curve[1], curve[2], curve[3], t * 0.3))
      close(cubicPoint(mid, h3, h4, curve[3], t), cubicPoint(curve[0], curve[1], curve[2], curve[3], 0.3 + t * 0.7))
    }
  })

  it('converts a quadratic to an equivalent cubic', () => {
    const [p0, p1, p2] = [{ x: 0, y: 0 }, { x: 100, y: -80 }, { x: 200, y: 0 }]
    const [c0, c1, c2, c3] = quadraticToCubic(p0, p1, p2)
    // Quadratic at t = 0.5 is (p0 + 2p1 + p2) / 4
    close(cubicPoint(c0, c1, c2, c3, 0.5), { x: 100, y: -40 })
  })

  it('smooths polyline vertices into a curve through every vertex', () => {
    const anchors = [{ x: 0, y: 0 }, { x: 100, y: 100 }, { x: 200, y: 0 }]
    const points = smoothPolyline(anchors)
    expect(points).toHaveLength(7)
    expect(isValidBezierLength(points.length)).toBe(true)
    expect(bezierAnchors(points)).toEqual(anchors)
  })

  it('finds the nearest point on a polyline and inserts a vertex there', () => {
    const line = [{ x: 0, y: 0 }, { x: 100, y: 0 }, { x: 100, y: 100 }]
    const hit = nearestOnPolyline(line, { x: 103, y: 40 })!
    expect(hit.segment).toBe(1)
    expect(hit.t).toBeCloseTo(0.4)
    expect(hit.distance).toBeCloseTo(3)
    expect(insertPolylinePoint(line, hit.segment, hit.t)).toEqual([
      { x: 0, y: 0 }, { x: 100, y: 0 }, { x: 100, y: 40 }, { x: 100, y: 100 },
    ])
  })

  it('finds the nearest point on a curve and splits that segment', () => {
    const onCurve = cubicPoint(curve[0], curve[1], curve[2], curve[3], 0.7)
    const hit = nearestOnBezier(curve, onCurve)!
    expect(hit.segment).toBe(0)
    expect(hit.t).toBeCloseTo(0.7, 3)
    expect(hit.distance).toBeLessThan(0.01)
    const points = insertBezierPoint(curve, hit.segment, hit.t)
    expect(points).toHaveLength(7)
    expect(Math.hypot(points[3].x - onCurve.x, points[3].y - onCurve.y)).toBeLessThan(0.01)
  })

  it('routes anchors orthogonally and folds straight stretches into one run', () => {
    expect(elbowRoute([{ x: 0, y: 0 }, { x: 200, y: 100 }])).toEqual([
      { x: 0, y: 0 }, { x: 200, y: 0 }, { x: 200, y: 100 },
    ])
    // The corner between the two collinear anchors disappears
    expect(elbowRoute([{ x: 0, y: 0 }, { x: 100, y: 0 }, { x: 200, y: 100 }])).toEqual([
      { x: 0, y: 0 }, { x: 200, y: 0 }, { x: 200, y: 100 },
    ])
  })

  it('derives alternating run directions, even across zero-length runs', () => {
    expect(elbowAxes([{ x: 0, y: 0 }, { x: 100, y: 0 }, { x: 100, y: 100 }, { x: 200, y: 100 }])).toEqual([true, false, true])
    expect(elbowAxes([{ x: 0, y: 0 }, { x: 0, y: 0 }, { x: 0, y: 100 }])).toEqual([true, false])
  })

  it('rounds elbow corners, shrinking the radius to fit short runs', () => {
    const commands = elbowPath([{ x: 0, y: 0 }, { x: 100, y: 0 }, { x: 100, y: 10 }], 24)
    expect(commands).toEqual([
      { type: 'M', to: { x: 0, y: 0 } },
      { type: 'L', to: { x: 95, y: 0 } },
      { type: 'Q', control: { x: 100, y: 0 }, to: { x: 100, y: 5 } },
      { type: 'L', to: { x: 100, y: 10 } },
    ])
  })

  it('adds a bend before an end run is dragged, keeping the end and a stub in place', () => {
    const z = [{ x: 0, y: 0 }, { x: 100, y: 0 }, { x: 100, y: 100 }, { x: 200, y: 100 }]
    expect(addElbowEndBend(z, 0, 40)).toEqual({
      points: [{ x: 0, y: 0 }, { x: 40, y: 0 }, { x: 40, y: 0 }, { x: 100, y: 0 }, { x: 100, y: 100 }, { x: 200, y: 100 }],
      run: 2,
    })
    // Short end run: the stub shrinks to half of it
    expect(addElbowEndBend(z, 2, 80)).toEqual({
      points: [{ x: 0, y: 0 }, { x: 100, y: 0 }, { x: 100, y: 100 }, { x: 150, y: 100 }, { x: 150, y: 100 }, { x: 200, y: 100 }],
      run: 2,
    })
    // Middle runs need no new bend
    expect(addElbowEndBend(z, 1, 40)).toEqual({ points: z, run: 1 })
  })

  it('folds a flattened bend back into one run', () => {
    // Bend added, then dragged back in line: the zero-length jog disappears
    const flattened = [{ x: 0, y: 0 }, { x: 40, y: 0 }, { x: 40, y: 0 }, { x: 100, y: 0 }, { x: 100, y: 100 }, { x: 200, y: 100 }]
    expect(foldElbow(flattened)).toEqual([{ x: 0, y: 0 }, { x: 100, y: 0 }, { x: 100, y: 100 }, { x: 200, y: 100 }])
    // A real bend stays
    const bent = [{ x: 0, y: 0 }, { x: 40, y: 0 }, { x: 40, y: 30 }, { x: 100, y: 30 }, { x: 100, y: 100 }]
    expect(foldElbow(bent)).toEqual(bent)
  })

  it('leaves elbow corners sharp for miter and cuts them straight for bevel', () => {
    const route = [{ x: 0, y: 0 }, { x: 100, y: 0 }, { x: 100, y: 100 }]
    expect(elbowPath(route, 24, 'miter')).toEqual([
      { type: 'M', to: { x: 0, y: 0 } },
      { type: 'L', to: { x: 100, y: 0 } },
      { type: 'L', to: { x: 100, y: 100 } },
    ])
    expect(elbowPath(route, 24, 'bevel')).toEqual([
      { type: 'M', to: { x: 0, y: 0 } },
      { type: 'L', to: { x: 76, y: 0 } },
      { type: 'L', to: { x: 100, y: 24 } },
      { type: 'L', to: { x: 100, y: 100 } },
    ])
  })

  it('removes interior points only', () => {
    const line = [{ x: 0, y: 0 }, { x: 50, y: 50 }, { x: 100, y: 0 }]
    expect(removePolylinePoint(line, 1)).toEqual([{ x: 0, y: 0 }, { x: 100, y: 0 }])
    expect(removePolylinePoint(line, 0)).toBeNull()
    expect(removePolylinePoint(line.slice(0, 2), 1)).toBeNull()

    const twoSegments = insertBezierPoint(curve, 0, 0.5)
    expect(removeBezierAnchor(twoSegments, 3)).toEqual([twoSegments[0], twoSegments[1], twoSegments[5], twoSegments[6]])
    expect(removeBezierAnchor(twoSegments, 2)).toBeNull()
    expect(removeBezierAnchor(twoSegments, 6)).toBeNull()
  })
})
