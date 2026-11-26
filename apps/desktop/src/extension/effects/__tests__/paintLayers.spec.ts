import { describe, expect, it } from 'vitest'
import { computed } from 'vue'
import { Gradient, Shadow } from 'fabric'
import { toRef } from '@/app/attribute/toRef'
import { Path } from '@/extension/object/Path'
import { propertiesToInclude } from '@/configs/canvas'
import type { EffectItem } from '@/types/common'
import { Textbox } from '@/extension/object/Textbox'
import {
  EFFECT_FILL, EFFECT_SHADOW, EFFECT_STROKE, bakedFontSize, bakesScale, effectsPadding, hidePaint, isPaintHidden,
  livePaints, paintLayerKinds, scaledPaints, setLayerShadow, showPaint,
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

  it('sizes a shadow layer in object units, whatever the transform', () => {
    // Text draws its shadow layers with this: they grow while it's resized
    const ctx = { getTransform: () => ({ a: 2, b: 0, c: 0, d: 4 }) } as unknown as CanvasRenderingContext2D
    setLayerShadow(ctx, layer({ type: EFFECT_SHADOW, blur: 10, offsetX: 3, offsetY: 5 }), 'black')
    expect(ctx).toMatchObject({ shadowColor: 'black', shadowBlur: 30, shadowOffsetX: 6, shadowOffsetY: 20 })
  })

  it('pads a text box render cache for its layers at the scale it is drawn', () => {
    const plain = new Textbox('Shadowed', { width: 300, fontSize: 20 })
    const shadowed = new Textbox('Shadowed', { width: 300, fontSize: 20 })
    shadowed.set({ effects: [layer({ type: EFFECT_SHADOW, blur: 10, offsetX: 0, offsetY: 0 })] } as any)
    const padding = (scale: number) => {
      plain.set({ scaleX: scale, scaleY: scale })
      shadowed.set({ scaleX: scale, scaleY: scale })
      return shadowed._getCacheCanvasDimensions().height - plain._getCacheCanvasDimensions().height
    }
    // 10 units of blur on each side, in the cache's own (scaled) pixels
    expect(padding(1)).toBe(20)
    expect(padding(3)).toBe(60)
  })
})

describe('resizing', () => {
  it('scales the stroke, shadow and layers the way they were drawn during the drag', () => {
    const shape = square({
      strokeWidth: 2,
      shadow: new Shadow({ color: 'red', blur: 4, offsetX: 3, offsetY: -5 }),
      effects: [
        layer({ type: EFFECT_STROKE, strokeWidth: 6, isSkew: true, offsetX: 1, offsetY: 2 }),
        layer({ type: EFFECT_SHADOW, blur: 10, offsetX: 4, offsetY: 4, shadowColor: 'blue' }),
        layer({ type: EFFECT_FILL, fill: '#00ff00' }),
      ],
    })

    const props = scaledPaints(shape, 2, 3)

    // Strokes follow the height, like text's font size
    expect(props.strokeWidth).toBe(6)
    expect(props.shadow).toBeInstanceOf(Shadow)
    expect(props.shadow).toMatchObject({ color: 'red', blur: 10, offsetX: 6, offsetY: -15 })
    expect(props.effects[0]).toMatchObject({ strokeWidth: 18, offsetX: 2, offsetY: 6 })
    expect(props.effects[1]).toMatchObject({ blur: 25, offsetX: 8, offsetY: 12, shadowColor: 'blue' })
    expect(props.effects[2]).toBe((shape as any).effects[2])
    // The object itself is untouched until the props are set
    expect(shape.strokeWidth).toBe(2)
  })

  it('leaves a uniform stroke and a non-scaling shadow alone, since they kept their size', () => {
    const shape = square({ strokeWidth: 2, strokeUniform: true, shadow: new Shadow({ blur: 4, nonScaling: true }) })
    expect(scaledPaints(shape, 2, 2)).toEqual({})
  })

  it('scales a hidden shadow, so it comes back at the right size', async () => {
    const shape = square({ shadow: new Shadow({ color: 'red', blur: 4, offsetX: 2, offsetY: 2 }) })
    hidePaint(shape, 'shadow')
    shape.set(scaledPaints(shape, 2, 2))
    await showPaint(shape, 'shadow')
    expect(shape.shadow).toMatchObject({ color: 'red', blur: 8, offsetX: 4, offsetY: 4 })
  })

  it('does nothing when the size did not change', () => {
    expect(scaledPaints(square({ shadow: new Shadow({ blur: 4 }) }), 1, 1)).toEqual({})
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

describe('what the sidebar shows while a text is being resized', () => {
  const text = () =>
    new Textbox('Resize me', {
      width: 300,
      fontSize: 20,
      stroke: '#000000',
      strokeWidth: 2,
      shadow: new Shadow({ color: 'red', blur: 4, offsetX: 3, offsetY: 5 }),
    })

  it('shows the sizes the text will have once the drag ends, and nothing different at rest', () => {
    const resized = text()
    expect(livePaints(resized)).toEqual({})
    expect(bakedFontSize(resized)).toBe(20)

    resized.set({ scaleX: 2, scaleY: 2 })
    expect(bakedFontSize(resized)).toBe(40)
    expect(livePaints(resized)).toMatchObject({ strokeWidth: 4 })
    expect(livePaints(resized).shadow).toMatchObject({ color: 'red', blur: 8, offsetX: 6, offsetY: 10 })
  })

  it('follows the scale as it changes, frame by frame', () => {
    const resized = toRef(text())
    const shown = computed(() => ({ size: bakedFontSize(resized), width: livePaints(resized).strokeWidth }))
    expect(shown.value).toEqual({ size: 20, width: undefined })

    resized.set({ scaleX: 1.5, scaleY: 1.5 })
    expect(shown.value).toEqual({ size: 30, width: 3 })
    resized.set({ scaleX: 3, scaleY: 3 })
    expect(shown.value).toEqual({ size: 60, width: 6 })
  })

  it('leaves objects that keep their scale alone: their numbers never jump', () => {
    const resized = square({ strokeWidth: 2, shadow: new Shadow({ blur: 4 }) })
    resized.set({ scaleX: 2, scaleY: 2 })
    expect(bakesScale(resized)).toBe(false)
    expect(livePaints(resized)).toEqual({})
    expect(bakedFontSize(resized as any)).toBeUndefined()
  })
})
