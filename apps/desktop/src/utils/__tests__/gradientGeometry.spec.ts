import { describe, expect, it, vi } from 'vitest'
import { classRegistry } from 'fabric'
import { Gradient } from '@/extension/gradient/Gradient'
import {
  ConicGeometry, LinearGeometry, RadialGeometry, defaultGeometry, gradientAngle, gradientOptions,
  moveHandle, offsetAtPointer, setGradientAngle, stopPosition,
} from '../gradientGeometry'

const page = { width: 400, height: 200 }
const stops = [{ color: '#000000', offset: 0 }, { color: '#ffffff', offset: 1 }]
const close = (a: { x: number; y: number }, b: { x: number; y: number }) => {
  expect(a.x).toBeCloseTo(b.x, 6)
  expect(a.y).toBeCloseTo(b.y, 6)
}

describe('gradient geometry', () => {
  it('defaults to the old gradients: horizontal linear, circle of half the page height', () => {
    expect(gradientOptions('linear', defaultGeometry('linear', page), page, stops).coords)
      .toEqual({ x1: 0, y1: 100, x2: 400, y2: 100 })
    const radial = gradientOptions('radial', defaultGeometry('radial', page), page, stops)
    expect(radial.gradientTransform).toEqual([100, 0, 0, 100, 200, 100])
  })

  it('reads and sets the angle of a linear gradient around its middle', () => {
    const geometry = defaultGeometry('linear', page)
    expect(gradientAngle('linear', geometry, page)).toBe(0)
    const turned = setGradientAngle('linear', geometry, page, 90) as LinearGeometry
    expect(gradientAngle('linear', turned, page)).toBe(90)
    // Turned around the middle of the page, keeping its 400px length
    close({ x: turned.start.x * 400, y: turned.start.y * 200 }, { x: 200, y: -100 })
    close({ x: turned.end.x * 400, y: turned.end.y * 200 }, { x: 200, y: 300 })
  })

  it('keeps the radial width axis perpendicular when the main axis turns', () => {
    const geometry = defaultGeometry('radial', page)
    const moved = moveHandle('radial', geometry, page, 'a', { x: 200, y: 250 }) as RadialGeometry
    const c = { x: moved.center.x * 400, y: moved.center.y * 200 }
    const u = { x: moved.a.x * 400 - c.x, y: moved.a.y * 200 - c.y }
    const v = { x: moved.b.x * 400 - c.x, y: moved.b.y * 200 - c.y }
    expect(u.x * v.x + u.y * v.y).toBeCloseTo(0, 6)
    expect(Math.hypot(v.x, v.y)).toBeCloseTo(100, 6)
  })

  it('moves every handle with the centre', () => {
    const geometry = defaultGeometry('conic', page) as ConicGeometry
    const moved = moveHandle('conic', geometry, page, 'center', { x: 100, y: 50 }) as ConicGeometry
    close(moved.center, { x: 0.25, y: 0.25 })
    close(moved.handle, { x: geometry.handle.x - 0.25, y: geometry.handle.y - 0.25 })
  })

  it('places stops along the axis or around the circle and reads them back', () => {
    const linear = defaultGeometry('linear', page)
    close(stopPosition('linear', linear, page, 0.25), { x: 100, y: 100 })
    expect(offsetAtPointer('linear', linear, page, { x: 300, y: 40 })).toBeCloseTo(0.75)

    const conic = defaultGeometry('conic', page)
    // Default sweep starts straight up; a quarter turn clockwise is to the right of the centre
    const quarter = stopPosition('conic', conic, page, 0.25)
    expect(quarter.x).toBeGreaterThan(200)
    expect(quarter.y).toBeCloseTo(100, 6)
    expect(offsetAtPointer('conic', conic, page, quarter)).toBeCloseTo(0.25, 6)
  })
})

describe('angular gradient', () => {
  it('is used when saved gradients are loaded', () => {
    expect(classRegistry.getClass('gradient')).toBe(Gradient)
  })

  it('draws with a canvas conic gradient and keeps its type when saved', () => {
    const options = gradientOptions('conic', defaultGeometry('conic', page), page, stops)
    const gradient = new Gradient(options)
    const live = { addColorStop: vi.fn() }
    const ctx = { createConicGradient: vi.fn(() => live) } as any
    expect(gradient.toLive(ctx)).toBe(live)
    expect(ctx.createConicGradient).toHaveBeenCalledWith(0, 0, 0)
    expect(live.addColorStop).toHaveBeenCalledTimes(2)
    expect(gradient.toObject().type).toBe('conic')
  })

  it('exports an SVG approximation instead of broken markup', () => {
    const gradient = new Gradient(gradientOptions('conic', defaultGeometry('conic', page), page, stops))
    expect(gradient.toSVG({ width: 400, height: 200 } as any)).toContain('<linearGradient')
  })
})
