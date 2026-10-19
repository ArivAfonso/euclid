import { describe, it, expect } from 'vitest'
import { FabricObject, Line as FabricLine, Rect, Textbox } from 'fabric'
import { changeObjectHeight, defaultControls, getDimensionLabel, isBeingRotated, renderCornerControl } from '@/app/fabricControls'
import { Polyline } from '@/extension/object/Polyline'
import { Textbox as EuclidTextbox } from '@/extension/object/Textbox'
import { UnitMode } from '@/utils/image'

// Same wiring as useCanvas: every object shares this control set.
FabricObject.ownDefaults.controls = defaultControls()

/**
 * Minimal stand-in for the fabric canvas: control placement only needs the
 * viewport transform, the current active object and the zoom. Avoiding a real
 * `Canvas` also avoids deferred rendering in jsdom (text drawing requires a
 * browser canvas context).
 */
const makeObject = () => {
  let active: FabricObject | undefined
  const fakeCanvas = {
    viewportTransform: [1, 0, 0, 1, 0, 0],
    getActiveObject: () => active,
    getZoom: () => 1,
    requestRenderAll: () => {},
  }
  const obj = new Textbox('hello', {
    width: 200,
    height: 100,
    left: 100,
    top: 100,
    originX: 'left',
    originY: 'top',
  })
  obj.canvas = fakeCanvas as never
  return {
    obj,
    setActive: (target?: FabricObject) => {
      active = target
    },
  }
}

/** Badge position relative to the element's (rotated) center. */
const badgeOffset = (obj: any) => {
  const badge = obj.oCoords.size
  const center = obj.getCenterPoint()
  return { x: Math.round(badge.x - center.x), y: Math.round(badge.y - center.y) }
}

/** Fabric adds stroke/padding rounding on top of the 18px gap. */
const expectRoughly = (actual: number, expected: number, tolerance = 2) => {
  expect(Math.abs(actual - expected)).toBeLessThanOrEqual(tolerance)
}

describe('app/fabricControls — dimension badge', () => {
  it('hangs below the element (bottom edge) while upright', () => {
    const { obj, setActive } = makeObject()
    setActive(obj)
    obj.setCoords()

    const offset = badgeOffset(obj)
    expectRoughly(offset.x, 0)
    expectRoughly(offset.y, 41) // half height + 18
  })

  it('rotating while already active swaps to the side edge (canvas handles)', () => {
    const { obj, setActive } = makeObject()
    setActive(obj)
    obj.setCoords()

    obj.set({ angle: 90 })
    obj.setCoords()

    const offset = badgeOffset(obj)
    expectRoughly(offset.x, 0)
    expectRoughly(offset.y, 118) // half width + 18 → still below on screen
  })

  it('rotating from the sidebar swaps to the same side (modifedElement path)', () => {
    const { obj, setActive } = makeObject()
    setActive(obj)
    obj.setCoords()

    // templatesStore.modifedElement(): set + setCoords + setActiveObject
    obj.set({ angle: 90, left: 100, top: 100 })
    obj.setCoords()
    setActive(obj)

    const offset = badgeOffset(obj)
    expectRoughly(offset.x, 0)
    expectRoughly(offset.y, 118)
  })

  it('setCoords while NOT active still computes the swapped side (regression)', () => {
    const { obj, setActive } = makeObject()
    setActive(obj)
    obj.setCoords()
    setActive(undefined) // element deselected

    obj.set({ angle: 90 })
    obj.setCoords()
    const whileInactive = badgeOffset(obj)

    setActive(obj)
    obj.setCoords()
    const afterReactivate = badgeOffset(obj)

    // Used to differ: the inactive pass kept stale control values from the
    // last active object, so the badge stayed on the old (bottom) side.
    expect(whileInactive).toEqual(afterReactivate)
    expectRoughly(afterReactivate.x, 0)
    expectRoughly(afterReactivate.y, 118)
  })

  it('stays on the visually-bottom side (via the local top edge) when flipped', () => {
    const { obj, setActive } = makeObject()
    setActive(obj)
    obj.setCoords()

    obj.set({ angle: 180 })
    obj.setCoords()

    const offset = badgeOffset(obj)
    expectRoughly(offset.x, 0)
    expectRoughly(offset.y, 41)
  })
})

describe('app/fabricControls — dimension badge text', () => {
  const PX = UnitMode.PX

  const rect = (angle = 0) =>
    new Rect({ width: 200, height: 100, strokeWidth: 0, angle, left: 0, top: 0 })

  const polyline = (points: { x: number; y: number }[]) => new Polyline(points, { strokeWidth: 4 })

  it('shows W × H for an upright element', () => {
    expect(getDimensionLabel(rect(), PX)).toBe('200 × 100')
  })

  it('keeps showing only W × H once an element has been rotated', () => {
    expect(getDimensionLabel(rect(30), PX)).toBe('200 × 100')
    expect(getDimensionLabel(rect(300), PX)).toBe('200 × 100')
  })

  it('swaps to only the angle while the rotation is being dragged', () => {
    const obj = rect(30)
    obj.canvas = { _currentTransform: { target: obj, action: 'rotate' } } as never
    expect(getDimensionLabel(obj, PX)).toBe('30°')

    // Same -180…180 convention as the sidebar angle input
    obj.set({ angle: 300 })
    expect(getDimensionLabel(obj, PX)).toBe('-60°')
  })

  it('only treats a rotate drag as a rotation in progress', () => {
    const obj = rect()
    expect(isBeingRotated(obj)).toBe(false)

    obj.canvas = { _currentTransform: { target: obj, action: 'rotate' } } as never
    expect(isBeingRotated(obj)).toBe(true)

    // Other drags (scaling, moving) keep the badge visible
    obj.canvas = { _currentTransform: { target: obj, action: 'scaleX' } } as never
    expect(isBeingRotated(obj)).toBe(false)

    // Rotation set: transform cleared, the size text is back
    obj.canvas = { _currentTransform: null } as never
    obj.set({ angle: 30 })
    expect(isBeingRotated(obj)).toBe(false)
    expect(getDimensionLabel(obj, PX)).toBe('200 × 100')
  })

  it('shows only length and angle for a line-tool polyline', () => {
    expect(getDimensionLabel(polyline([{ x: 0, y: 0 }, { x: 200, y: 0 }]), PX)).toBe('200 ∠ 0°')
    expect(getDimensionLabel(polyline([{ x: 0, y: 0 }, { x: 100, y: 100 }]), PX)).toBe('141.42 ∠ 45°')
    expect(getDimensionLabel(polyline([{ x: 100, y: 0 }, { x: 0, y: 0 }]), PX)).toBe('100 ∠ 180°')
    expect(getDimensionLabel(polyline([{ x: 0, y: 100 }, { x: 100, y: 0 }]), PX)).toBe('141.42 ∠ -45°')
  })

  it('sums the segments of a broken line, angle from first to last point', () => {
    const label = getDimensionLabel(
      polyline([{ x: 0, y: 0 }, { x: 100, y: 0 }, { x: 100, y: 100 }]),
      PX,
    )
    expect(label).toBe('200 ∠ 45°')
  })

  it('includes the object scale in the line length', () => {
    const line = polyline([{ x: 0, y: 0 }, { x: 100, y: 0 }])
    line.set({ scaleX: 2 })
    expect(getDimensionLabel(line, PX)).toBe('200 ∠ 0°')
  })

  it('treats a plain fabric Line the same way', () => {
    const line = new FabricLine([0, 0, 0, 300], { strokeWidth: 2 })
    expect(getDimensionLabel(line, PX)).toBe('300 ∠ 90°')
  })

  it('converts the length to the selected unit', () => {
    // 1080px is 3.6in at 300 DPI
    expect(getDimensionLabel(polyline([{ x: 0, y: 0 }, { x: 1080, y: 0 }]), UnitMode.INCH)).toBe('3.6 ∠ 0°')
  })
})

describe('Polyline controls', () => {
  it('uses the shared corner anchor for endpoints and carries a dimension badge', () => {
    const line = new Polyline([{ x: 0, y: 0 }, { x: 200, y: 0 }], {})

    expect(line.controls[0].render).toBe(renderCornerControl)
    expect(line.controls[1].render).toBe(renderCornerControl)
    expect(line.controls.size).toBeDefined()
  })

  it('positions the badge without touching side handles it does not have', () => {
    const line = new Polyline([{ x: 0, y: 0 }, { x: 200, y: 0 }], { left: 0, top: 0 })
    line.canvas = {
      viewportTransform: [1, 0, 0, 1, 0, 0],
      getActiveObject: () => line,
      getZoom: () => 1,
      requestRenderAll: () => {},
    } as never

    expect(() => line.setCoords()).not.toThrow()
    expect((line as any).oCoords.size).toBeDefined()
  })

  it('drops the length/angle badge for multi-segment polylines and curves', () => {
    const broken = new Polyline([{ x: 0, y: 0 }, { x: 0, y: 100 }, { x: 200, y: 100 }], {})
    expect(broken.controls.size).toBeUndefined()

    const curve = new Polyline(
      [{ x: 0, y: 0 }, { x: 60, y: -100 }, { x: 140, y: 100 }, { x: 200, y: 0 }],
      { curveType: 'bezier' },
    )
    expect(curve.curveType).toBe('bezier')
    expect(curve.controls.size).toBeUndefined()
    // Anchors keep the corner handle, control handles get their own look
    expect(curve.controls[0].render).toBe(renderCornerControl)
    expect(curve.controls[3].render).toBe(renderCornerControl)
    expect(curve.controls[1].render).not.toBe(renderCornerControl)
  })

  it('falls back to straight segments when a bezier point list is malformed', () => {
    const line = new Polyline([{ x: 0, y: 0 }, { x: 50, y: 0 }, { x: 100, y: 0 }], { curveType: 'bezier' })
    expect(line.curveType).toBe('straight')
  })

  it('switches between straight and bezier without moving the line', () => {
    const line = new Polyline([{ x: 0, y: 0 }, { x: 100, y: 100 }, { x: 200, y: 0 }], { left: 40, top: 60 })
    const firstBefore = line.pointToViewport(0)
    const lastBefore = line.pointToViewport(2)

    line.setCurveType('bezier')
    expect(line.points).toHaveLength(7)
    expect(Object.keys(line.controls)).toHaveLength(7)
    expect(line.pointToViewport(0).distanceFrom(firstBefore)).toBeLessThan(1e-6)
    expect(line.pointToViewport(6).distanceFrom(lastBefore)).toBeLessThan(1e-6)

    line.setCurveType('straight')
    expect(line.points.map(({ x, y }) => ({ x, y }))).toEqual([{ x: 0, y: 0 }, { x: 100, y: 100 }, { x: 200, y: 0 }])
    expect(line.pointToViewport(2).distanceFrom(lastBefore)).toBeLessThan(1e-6)
  })

  it('gives an elbowed line end handles plus one pill per run, and no badge', () => {
    const elbow = new Polyline(
      [{ x: 0, y: 0 }, { x: 100, y: 0 }, { x: 100, y: 100 }, { x: 200, y: 100 }],
      { curveType: 'elbow', strokeLineJoin: 'round' },
    )
    expect(elbow.curveType).toBe('elbow')
    expect(Object.keys(elbow.controls).sort()).toEqual(['0', '3', 'run0', 'run1', 'run2'])
    expect(elbow.controls[0].render).toBe(renderCornerControl)
    expect(elbow.toSVG()).toMatch(/<path [^>]*d="M [^"]* Q /)
  })

  it('converts a straight line to an elbowed route and back without moving it', () => {
    const line = new Polyline([{ x: 0, y: 0 }, { x: 200, y: 100 }], { left: 10, top: 20 })
    const lastBefore = line.pointToViewport(1)
    line.setCurveType('elbow')
    expect(line.points.map(({ x, y }) => ({ x, y }))).toEqual([{ x: 0, y: 0 }, { x: 200, y: 0 }, { x: 200, y: 100 }])
    expect(line.pointToViewport(2).distanceFrom(lastBefore)).toBeLessThan(1e-6)
    line.setCurveType('bezier')
    expect(line.points).toHaveLength(7)
  })

  it('exports a bezier line as an SVG path', () => {
    const curve = new Polyline(
      [{ x: 0, y: 0 }, { x: 60, y: -100 }, { x: 140, y: 100 }, { x: 200, y: 0 }],
      { curveType: 'bezier' },
    )
    expect(curve.toSVG()).toMatch(/<path [^>]*d="M -?[\d.]+ -?[\d.]+ C /)
  })
})

describe('textbox frame height', () => {
  const makeText = () =>
    // Explicit line breaks: independent of how the test canvas wraps text
    new EuclidTextbox('one\ntwo\nthree\nfour\nfive\nsix', {
      width: 60,
      left: 0,
      top: 0,
      originX: 'left',
      originY: 'top',
      fontSize: 20,
    })

  /** Drag the bottom handle so the frame's bottom edge lands at local `y`. */
  const dragBottomTo = (obj: EuclidTextbox, y: number) => {
    const transform = { target: obj, corner: 'mb', originX: 'left', originY: 'top' } as never
    return changeObjectHeight({} as never, transform, 0, y)
  }

  it('lets the frame end above the last text line and keeps it there', () => {
    const obj = makeText()
    const textHeight = obj.calcTextHeight()
    expect(textHeight).toBeGreaterThan(40)

    dragBottomTo(obj, 30)
    expect(obj.height).toBe(30)
    expect(obj.fixedHeight).toBe(30)

    // A relayout (typing, restyling, re-wrapping) no longer snaps it back
    obj.initDimensions()
    expect(obj.height).toBe(30)
    obj.set({ fontSize: 22 })
    expect(obj.height).toBe(30)
  })

  it('returns to automatic height when dragged back to the text height', () => {
    const obj = makeText()
    dragBottomTo(obj, 30)
    expect(obj.fixedHeight).toBe(30)

    dragBottomTo(obj, obj.calcTextHeight() + 25)
    expect(obj.fixedHeight).toBeNull()
    expect(obj.height).toBe(obj.calcTextHeight())
  })

  it('serializes the fixed height so it survives save and reload', async () => {
    const { propertiesToInclude } = await import('@/configs/canvas')
    const obj = makeText()
    dragBottomTo(obj, 30)

    expect(propertiesToInclude).toContain('fixedHeight')
    const copy = await EuclidTextbox.fromObject(obj.toObject(propertiesToInclude as never) as never)
    expect(copy.fixedHeight).toBe(30)
    expect(copy.height).toBe(30)
  })
})
