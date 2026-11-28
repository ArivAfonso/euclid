import { describe, expect, it } from 'vitest'
import { Circle, Rect, util, type FabricObject } from 'fabric'
import { Gradient } from '@/extension/gradient/Gradient'
import '@/extension/object/Circle'

// Behaviour Euclid relies on after the move to fabric 7 (see extension/fabricDefaults.ts)
describe('fabric 7 compatibility', () => {
  it('positions new objects by their top-left corner', () => {
    const rect = new Rect({ left: 10, top: 20, width: 100, height: 50, strokeWidth: 0 })
    expect(rect.originX).toBe('left')
    expect(rect.originY).toBe('top')
    expect(rect.getCenterPoint()).toMatchObject({ x: 60, y: 45 })
  })

  it('loads saved objects without origins at their top-left corner', async () => {
    const [circle] = await util.enlivenObjects<FabricObject>([
      { type: 'Circle', left: 0, top: 0, radius: 25, strokeWidth: 0 },
    ])
    expect(circle).toBeInstanceOf(Circle)
    expect(circle.getCenterPoint()).toMatchObject({ x: 25, y: 25 })
  })

  it('keeps the opacity of fabric 6 color stops', () => {
    const gradient = new Gradient({
      type: 'linear',
      coords: { x1: 0, y1: 0, x2: 1, y2: 0 },
      colorStops: [
        { offset: 0, color: 'rgb(255,0,0)', opacity: 0.5 },
        { offset: 1, color: '#0000ff' },
      ],
    })
    expect(gradient.colorStops).toEqual([
      { offset: 0, color: 'rgba(255,0,0,0.5)' },
      { offset: 1, color: '#0000ff' },
    ])
  })
})
