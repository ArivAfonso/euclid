import { describe, expect, it } from 'vitest'
import { util } from 'fabric'
import { Path } from '@/extension/object/Path'
import {
  contoursToPath, hasCurvedSegments, insertOutlinePoint, nearestOnContours, pathToContours,
  removeOutlinePoint, setOutlineEdges,
} from '../pathEdit'

const square = () => pathToContours(util.makePathSimpler(util.parsePath('M 0 0 L 100 0 L 100 100 L 0 100 Z')) as any)

describe('shape outline model', () => {
  it('reads a closed path into anchors and segments, including the closing edge', () => {
    const [contour] = square()
    expect(contour.closed).toBe(true)
    expect(contour.anchors).toEqual([{ x: 0, y: 0 }, { x: 100, y: 0 }, { x: 100, y: 100 }, { x: 0, y: 100 }])
    expect(contour.segments).toHaveLength(4)
    expect(contoursToPath([contour])).toEqual([
      ['M', 0, 0], ['L', 100, 0], ['L', 100, 100], ['L', 0, 100], ['L', 0, 0], ['Z'],
    ])
  })

  it('does not duplicate the start when the last segment already returns to it', () => {
    const [contour] = pathToContours([['M', 0, 0], ['L', 100, 0], ['L', 50, 80], ['L', 0, 0], ['Z']])
    expect(contour.anchors).toHaveLength(3)
    expect(contour.segments).toHaveLength(3)
  })

  it('converts quadratic corners (rounded rectangles) to cubic handles', () => {
    const [contour] = pathToContours([['M', 10, 0], ['L', 90, 0], ['Q', 100, 0, 100, 10], ['L', 100, 100], ['Z']])
    expect(hasCurvedSegments([contour])).toBe(true)
    // First handle sits 2/3 of the way from the start (90, 0) to the quadratic's control (100, 0)
    expect(contour.segments[1].c1!.x).toBeCloseTo(90 + (100 - 90) * 2 / 3)
  })

  it('adds a point on the closing edge and removes it again', () => {
    const contours = square()
    const hit = nearestOnContours(contours, { x: -2, y: 50 })!
    expect(hit.segment).toBe(3)
    const added = insertOutlinePoint(contours, hit.contour, hit.segment, hit.t)
    expect(added[0].anchors).toHaveLength(5)
    expect(added[0].anchors[4]).toEqual({ x: 0, y: 50 })
    expect(removeOutlinePoint(added, 0, 4)![0].anchors).toEqual(contours[0].anchors)
  })

  it('keeps at least three points on a closed outline', () => {
    const triangle = pathToContours([['M', 0, 0], ['L', 100, 0], ['L', 50, 80], ['Z']])
    expect(removeOutlinePoint(triangle, 0, 1)).toBeNull()
  })

  it('curves straight edges through the same points and straightens them again', () => {
    const curved = setOutlineEdges(square(), 'curved')
    expect(hasCurvedSegments(curved)).toBe(true)
    expect(curved[0].anchors).toEqual(square()[0].anchors)
    expect(hasCurvedSegments(setOutlineEdges(curved, 'straight'))).toBe(false)
  })
})

describe('Path point editing', () => {
  const makeShape = () => new Path('M 0 0 L 100 0 L 100 100 L 0 100 Z' as any, { left: 50, top: 80 } as any)

  it('swaps the transformer for one control per anchor and back', () => {
    const shape = makeShape()
    const original = shape.controls
    shape.enterPointEditing()
    expect(shape.isEditingPoints).toBe(true)
    expect(Object.keys(shape.controls)).toEqual(['a0-0', 'a0-1', 'a0-2', 'a0-3'])
    shape.exitPointEditing()
    expect(shape.controls).toBe(original)
  })

  it('reshapes without moving the untouched part of the shape', () => {
    const shape = makeShape()
    shape.enterPointEditing()
    const corner = shape.outlineToViewport(shape.contours[0].anchors[2])
    // Push the top edge's new midpoint far up: the bounds grow, the opposite corner must stay put
    const added = insertOutlinePoint(shape.contours, 0, 0, 0.5)
    added[0].anchors[1] = { x: 50, y: -60 }
    shape.applyContours(added)
    expect(shape.outlineToViewport(shape.contours[0].anchors[3]).distanceFrom(corner)).toBeLessThan(1e-6)
    expect(Object.keys(shape.controls)).toHaveLength(5)
  })

  it('curves its edges, adding a handle pair per edge', () => {
    const shape = makeShape()
    shape.enterPointEditing()
    shape.setEdges('curved')
    expect(shape.hasCurvedEdges()).toBe(true)
    expect(Object.keys(shape.controls)).toHaveLength(4 + 8)
  })
})
