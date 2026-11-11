import { describe, expect, it } from 'vitest'
import { Gradient, Shadow } from 'fabric'
import { Path } from '@/extension/object/Path'
import { propertiesToInclude } from '@/configs/canvas'
import type { EffectItem } from '@/types/common'
import {
  EFFECT_FILL, EFFECT_SHADOW, EFFECT_STROKE, effectsPadding, hidePaint, isPaintHidden, paintLayerKinds, showPaint,
} from '@/extension/effects/paintLayers'

const layer = (patch: Partial<EffectItem>): EffectItem => ({
  id: Math.random().toString(36).slice(2),
  type: EFFECT_STROKE,
  isFill: false,
  isStroke: false,
  isSkew: false,
  visible: true,
  stroke: '#000000',
  strokeWidth: 1,
  strokeLineJoin: 'round',
  ...patch,
})

/** A 2D context that records every drawing call with the styles in effect at that moment */
const recordingContext = (scale = 1) => {
  const state: Record<string, unknown> = {}
  const calls: { name: string; fillStyle?: unknown; strokeStyle?: unknown; lineWidth?: unknown; shadowColor?: unknown; shadowOffsetX?: unknown; shadowOffsetY?: unknown }[] = []
  const ctx = new Proxy(state, {
    get(target, key: string) {
      if (key === 'getTransform') return () => ({ a: scale, b: 0, c: 0, d: scale, e: 0, f: 0 })
      if (key in target) return target[key]
      return () => {
        calls.push({
          name: key,
          fillStyle: target.fillStyle,
          strokeStyle: target.strokeStyle,
          lineWidth: target.lineWidth,
          shadowColor: target.shadowColor,
          shadowOffsetX: target.shadowOffsetX,
          shadowOffsetY: target.shadowOffsetY,
        })
      }
    },
    set(target, key: string, value) {
      target[key] = value
      return true
    },
  })
  return { ctx: ctx as unknown as CanvasRenderingContext2D, calls }
}

const square = (props: Record<string, unknown> = {}) =>
  new Path('M 0 0 L 100 0 L 100 100 L 0 100 z', { fill: '#ff0000', stroke: '#000000', strokeWidth: 2, ...props })

describe('stacked paint layers', () => {
  it('lets shapes stack fills, strokes and shadows', () => {
    expect(paintLayerKinds(square())).toEqual(['fill', 'stroke', 'shadow'])
  })

  it('pads the render cache by how far the visible layers reach', () => {
    expect(effectsPadding([layer({ type: EFFECT_STROKE, strokeWidth: 10 })])).toBe(5)
    expect(effectsPadding([layer({ type: EFFECT_SHADOW, blur: 4, offsetX: -6, offsetY: 2 })])).toBe(10)
    expect(effectsPadding([layer({ type: EFFECT_STROKE, strokeWidth: 40, visible: false })])).toBe(0)
    expect(effectsPadding([layer({ type: EFFECT_FILL, fill: '#00ff00' })])).toBe(0)

    const shape = square()
    const plain = shape._getCacheCanvasDimensions()
    shape.set({ effects: [layer({ type: EFFECT_STROKE, strokeWidth: 20 })] } as any)
    const padded = shape._getCacheCanvasDimensions()
    expect(padded.width - plain.width).toBeGreaterThanOrEqual(Math.floor(20 * plain.zoomX))
    expect(padded.height - plain.height).toBeGreaterThanOrEqual(Math.floor(20 * plain.zoomY))
  })

  it('draws stroke layers under the shape and fill layers over its fill, under its stroke', () => {
    const shape = square({
      effects: [
        layer({ type: EFFECT_STROKE, stroke: '#00ff00', strokeWidth: 12 }),
        layer({ type: EFFECT_FILL, fill: '#0000ff' }),
        layer({ type: EFFECT_STROKE, stroke: '#ff00ff', strokeWidth: 30, visible: false }),
      ],
    })
    const { ctx, calls } = recordingContext()
    shape._renderPaintInOrder(ctx)
    const paints = calls
      .filter((call) => call.name === 'fill' || call.name === 'stroke')
      .map((call) => `${call.name} ${call.name === 'fill' ? call.fillStyle : call.strokeStyle}`)
    expect(paints).toEqual(['stroke #00ff00', 'fill #ff0000', 'fill #0000ff', 'stroke #000000'])
  })

  it('draws a shadow layer as a shadow only, scaled to the object', () => {
    const shape = square({ effects: [layer({ type: EFFECT_SHADOW, shadowColor: 'red', offsetX: 3, offsetY: 4, blur: 0 })] })
    const { ctx, calls } = recordingContext(2)
    shape._renderPaintInOrder(ctx)
    const shadowed = calls.find((call) => call.name === 'fill' && call.shadowColor === 'red')
    expect(shadowed).toBeDefined()
    // The shape is drawn far off (translated by -100000) and its shadow brought back
    expect(calls.some((call) => call.name === 'translate')).toBe(true)
    expect(shadowed!.shadowOffsetX).toBe(100000 * 2 + 3 * 2)
    expect(shadowed!.shadowOffsetY).toBe(4 * 2)
  })
})

describe('hiding a paint with the eye', () => {
  it('moves a color fill aside and brings it back', async () => {
    const shape = square()
    hidePaint(shape, 'fill')
    expect(shape.fill).toBe('transparent')
    expect(isPaintHidden(shape, 'fill')).toBe(true)
    // Saved with the element, so a reload keeps it hidden
    expect((shape.toObject(propertiesToInclude as any) as any).hiddenPaints).toEqual({ fill: '#ff0000' })

    await showPaint(shape, 'fill')
    expect(shape.fill).toBe('#ff0000')
    expect(isPaintHidden(shape, 'fill')).toBe(false)
    expect((shape as any).hiddenPaints).toBeUndefined()
  })

  it('revives a hidden gradient and shadow', async () => {
    const shape = square({
      fill: new Gradient({
        type: 'linear',
        coords: { x1: 0, y1: 0, x2: 100, y2: 0 },
        colorStops: [{ offset: 0, color: 'red' }, { offset: 1, color: 'blue' }],
      }),
      shadow: new Shadow({ color: 'rgba(0,0,0,0.5)', offsetX: 2, offsetY: 3, blur: 4 }),
    })

    hidePaint(shape, 'fill')
    hidePaint(shape, 'shadow')
    expect(shape.shadow).toBeNull()

    await showPaint(shape, 'fill')
    await showPaint(shape, 'shadow')
    const fill = shape.fill as Gradient<'linear'>
    expect(fill.type).toBe('linear')
    expect(fill.colorStops).toHaveLength(2)
    expect(shape.shadow).toBeInstanceOf(Shadow)
    expect(shape.shadow!.offsetX).toBe(2)
    expect(shape.shadow!.blur).toBe(4)
  })
})
