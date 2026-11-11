import { computed, ref, watch } from 'vue'
import { storeToRefs } from 'pinia'
import type { Image } from 'fabric'
import { useMainStore, useTemplatesStore } from '@/store'
import { ElementNames } from '@/types/elements'
import { propertiesToInclude } from '@/configs/canvas'
import { IMAGE_EFFECTS, getEffectByType } from '@/configs/imageEffects'
import { ImageEffectsProcessor } from '@/extension/effects/imageEffectsProcessor'
import type { ImageEffect, ImageEffectType } from '@/types/imageEffects'
import useCanvas from '@/views/Canvas/useCanvas'
import useHistorySnapshot from '@/hooks/useHistorySnapshot'

interface ImageWithEffects extends Image {
  originSrc?: string
  imageEffects?: ImageEffect[]
  imageEffectsOriginalSrc?: string
}

const SUPPORTED = new Set(IMAGE_EFFECTS.map((effect) => effect.type))
const clone = (effects: ImageEffect[] = []) => JSON.parse(JSON.stringify(effects)) as ImageEffect[]

/**
 * The pixel effects of the selected image (pixelize, halftone ...): a list
 * the Effects section shows next to the shadows. Each entry can be hidden
 * (`enabled`), retyped or removed; every change re-processes the image from
 * its original pixels.
 */
export default function useImageEffects() {
  const [canvas] = useCanvas()
  const { canvasObject } = storeToRefs(useMainStore())
  const templatesStore = useTemplatesStore()
  const { addHistorySnapshot } = useHistorySnapshot()
  const processor = new ImageEffectsProcessor()

  const image = computed(() => {
    const element = canvasObject.value as ImageWithEffects | undefined
    return element && String(element.type).toLowerCase() === ElementNames.IMAGE ? element : undefined
  })

  const effects = ref<ImageEffect[]>([])
  const processing = ref(false)
  let originalSrc: string | null = null

  watch(image, (element) => {
    effects.value = element && Array.isArray(element.imageEffects)
      ? clone(element.imageEffects).filter((effect) => SUPPORTED.has(effect.type))
      : []
    originalSrc = element ? element.imageEffectsOriginalSrc || element.originSrc || null : null
  }, { immediate: true })

  const persist = (element: ImageWithEffects) => {
    const base = originalSrc || undefined
    element.set({ imageEffects: clone(effects.value), imageEffectsOriginalSrc: base, originSrc: base } as any)
    templatesStore.updateElement({ id: (element as any).id, props: element.toObject(propertiesToInclude as any[]) as any })
  }

  /** Re-process the image with every enabled effect, in order */
  const apply = async () => {
    const element = image.value
    if (!element) return
    const active = effects.value.filter((effect) => effect.enabled !== false)
    try {
      processing.value = true
      if (!active.length) {
        if (originalSrc) await element.setSrc(originalSrc)
        if (!effects.value.length) originalSrc = null
      } else {
        if (!originalSrc) originalSrc = element.imageEffectsOriginalSrc || element.originSrc || element.getSrc()
        const source = new window.Image()
        source.crossOrigin = 'anonymous'
        await new Promise<void>((resolve, reject) => {
          source.onload = () => resolve()
          source.onerror = () => reject(new Error('Failed to load image'))
          source.src = originalSrc!
        })
        const result = await processor.applyEffects(source, effects.value)
        await element.setSrc(processor.toDataURL(result))
      }
      persist(element)
      canvas.renderAll()
      addHistorySnapshot()
    } catch (error) {
      console.error('Error applying image effects:', error)
    } finally {
      processing.value = false
    }
  }

  const create = (type: ImageEffectType): ImageEffect | null => {
    const config = getEffectByType(type)
    if (!config) return null
    return { ...config.defaultSettings, type, enabled: true } as ImageEffect
  }

  /** Types already in the list (each effect can be applied once) */
  const usedTypes = computed(() => new Set(effects.value.map((effect) => effect.type)))

  const add = (type: ImageEffectType) => {
    if (usedTypes.value.has(type)) return
    const effect = create(type)
    if (!effect) return
    effects.value.push(effect)
    apply()
  }

  const remove = (index: number) => {
    effects.value.splice(index, 1)
    apply()
  }

  const toggle = (index: number) => {
    const effect = effects.value[index]
    if (!effect) return
    effect.enabled = effect.enabled === false
    apply()
  }

  const retype = (index: number, type: ImageEffectType) => {
    const current = effects.value[index]
    if (!current || current.type === type || usedTypes.value.has(type)) return
    const effect = create(type)
    if (!effect) return
    effect.enabled = current.enabled
    effects.value.splice(index, 1, effect)
    apply()
  }

  const nameOf = (type: ImageEffectType) => getEffectByType(type)?.name || type

  return { image, effects, processing, apply, add, remove, toggle, retype, nameOf, usedTypes }
}
