import { computed } from 'vue'
import { storeToRefs } from 'pinia'
import { nanoid } from 'nanoid'
import { debounce } from 'lodash-es'
import type { FabricObject } from 'fabric'
import { useMainStore } from '@/store'
import useCanvas from '@/views/Canvas/useCanvas'
import type { EffectItem } from '@/types/common'
import { EFFECT_FILL, EFFECT_SHADOW, EFFECT_STROKE, livePaints } from '@/extension/effects/paintLayers'

/**
 * Shared plumbing for the Fill / Stroke / Effects sections: the selected
 * element, its extra paint layers, and redrawing after a change.
 */

export type LayerElement = FabricObject & {
  effects?: EffectItem[]
  renderEffects?: () => unknown
  hiddenPaints?: Record<string, unknown>
}

/** Images bake layers into their pixels: wait for a pause before re-baking (dragging a color ...) */
const bakeImageLayers = debounce((target: LayerElement) => target.renderEffects?.(), 150)

export const useLayerElement = () => {
  const { canvasObject } = storeToRefs(useMainStore())
  const element = computed(() => canvasObject.value as LayerElement | undefined)

  /**
   * The stroke width, shadow and layers to show, when they differ from the
   * element's own: while a text is resized they grow with it, and this holds
   * the sizes they'll have when the drag ends, so the numbers move with the
   * handle. Empty otherwise; read `live.value.x ?? element.value.x`.
   */
  const live = computed(() => livePaints(element.value))

  /** Layers of one type, in stacking order as the list shows them */
  const layersOf = (type: number) => ((live.value.effects ?? element.value?.effects ?? []) as EffectItem[]).filter((item) => item.type === type)

  /** Redraw after an edit; images bake their layers into the pixels, so they re-bake */
  const redraw = (layersChanged = false) => {
    const [canvas] = useCanvas()
    const target = element.value
    if (!target) return
    if (layersChanged && typeof target.renderEffects === 'function') {
      if (String(target.type).toLowerCase() === 'image') bakeImageLayers(target)
      else target.renderEffects()
    }
    target.set({ dirty: true })
    canvas?.requestRenderAll()
  }

  const addLayer = (item: EffectItem, atStart = false) => {
    const target = element.value
    if (!target) return
    const effects = [...(target.effects ?? [])]
    if (atStart) effects.unshift(item)
    else effects.push(item)
    target.set({ effects })
    redraw(true)
  }

  const updateLayer = (id: string, patch: Partial<EffectItem>, layersChanged = true) => {
    const target = element.value
    if (!target?.effects) return
    target.set({ effects: target.effects.map((item) => (item.id === id ? { ...item, ...patch } : item)) })
    redraw(layersChanged)
  }

  const removeLayer = (id: string) => {
    const target = element.value
    if (!target?.effects) return
    target.set({ effects: target.effects.filter((item) => item.id !== id) })
    redraw(true)
  }

  return { element, live, layersOf, redraw, addLayer, updateLayer, removeLayer }
}

const baseLayer = (): EffectItem => ({
  id: nanoid(8),
  type: EFFECT_STROKE,
  isFill: false,
  isStroke: false,
  isSkew: false,
  visible: true,
  stroke: '#000000',
  strokeWidth: 1,
  strokeLineJoin: 'round',
  offsetX: 0,
  offsetY: 0,
  blur: 0,
  shadowColor: 'rgba(0, 0, 0, 0.25)',
})

export const newStrokeLayer = (strokeWidth: number, stroke = '#D9D9D9'): EffectItem => ({
  ...baseLayer(),
  type: EFFECT_STROKE,
  isStroke: true,
  stroke,
  strokeWidth,
})

export const newShadowLayer = (): EffectItem => ({
  ...baseLayer(),
  type: EFFECT_SHADOW,
  offsetX: 0,
  offsetY: 4,
  blur: 4,
  shadowColor: 'rgba(0, 0, 0, 0.25)',
})

export const newFillLayer = (fill = '#D9D9D9'): EffectItem => ({
  ...baseLayer(),
  type: EFFECT_FILL,
  isFill: true,
  fill,
})

/** Text elements (their stroke sits under the fill by default, like an outline) */
const TEXT_TYPES = ['textbox', 'text', 'i-text', 'itext', 'arctext', 'verticaltext', 'curvedtext']
export const isTextElement = (element?: FabricObject | null) => !!element && TEXT_TYPES.includes(String(element.type).toLowerCase())
