<template>
  <!--
    Stroke, like Figma's: the element's own stroke, then any stacked stroke
    layers (outlines drawn under it, each wider than the last), all in one
    list. + adds the stroke, then a layer; each row has its color and weight,
    a settings popover, show / hide and remove.
  -->
  <PanelSection v-if="element" title="Stroke" :empty="isEmpty" @add="addStroke">
    <template #actions>
      <PropIconButton v-if="canAdd" :label="hasPrimary ? 'Add stroke layer' : 'Add stroke'" @click="addStroke"><Plus /></PropIconButton>
    </template>

    <!-- The element's own stroke -->
    <PropLayerRow v-if="hasPrimary" name="stroke" :visible="!primaryHidden" @toggle="togglePrimary" @remove="removePrimary">
      <PropColor label="Stroke" :model-value="primaryColor" @update:model-value="setPrimaryColor">
        <template #end>
          <PropNumber
            :icon="StrokeWeightIcon"
            title="Stroke weight"
            class="w-[60px] flex-none rounded-none border-0 bg-transparent px-1.5 hover:border-0 focus-within:bg-transparent"
            :min="0"
            :max="500"
            :precision="1"
            :model-value="primaryWidth"
            @update:model-value="setPrimaryWidth"
          />
        </template>
      </PropColor>
      <template #actions>
        <Popover>
          <PopoverTrigger as-child>
            <button type="button" :class="ICON_BUTTON_CLASS" title="Stroke settings" aria-label="Stroke settings"><SlidersHorizontal /></button>
          </PopoverTrigger>
          <PropPopover title="Stroke settings">
            <div :class="POPOVER_SECTION_CLASS">
              <PropRow label="Style">
                <div :class="SEGMENTED_CLASS" class="flex-1">
                  <button type="button" :class="SEGMENT_CLASS" :data-active="!isDashed || undefined" @click="setDashed(false)">Solid</button>
                  <button type="button" :class="SEGMENT_CLASS" :data-active="isDashed || undefined" @click="setDashed(true)">Dashed</button>
                </div>
              </PropRow>
              <template v-if="isDashed">
                <PropRow label="Dash">
                  <PropNumber title="Dash length" :min="1" :max="500" :model-value="dash" @update:model-value="(value) => setDash(value, gap)" />
                </PropRow>
                <PropRow label="Gap">
                  <PropNumber title="Gap length" :min="0" :max="500" :model-value="gap" @update:model-value="(value) => setDash(dash, value)" />
                </PropRow>
              </template>
              <PropRow label="Cap">
                <div :class="SEGMENTED_CLASS" class="flex-1">
                  <button
                    v-for="cap in CAPS"
                    :key="cap.value"
                    type="button"
                    :class="SEGMENT_CLASS"
                    :title="`${cap.label} cap`"
                    :aria-label="`${cap.label} cap`"
                    :data-active="lineCap === cap.value || undefined"
                    @click="setProp({ strokeLineCap: cap.value })"
                  ><component :is="cap.icon" /></button>
                </div>
              </PropRow>
            </div>
            <div :class="POPOVER_SECTION_CLASS">
              <PropRow label="Join">
                <div :class="SEGMENTED_CLASS" class="flex-1">
                  <button
                    v-for="join in JOINS"
                    :key="join.value"
                    type="button"
                    :class="SEGMENT_CLASS"
                    :title="`${join.label} join`"
                    :aria-label="`${join.label} join`"
                    :data-active="lineJoin === join.value || undefined"
                    @click="setProp({ strokeLineJoin: join.value })"
                  ><component :is="join.icon" /></button>
                </div>
              </PropRow>
              <PropRow v-if="lineJoin === 'miter'" label="Miter limit">
                <PropNumber title="Miter limit" :min="1" :max="50" :precision="1" :model-value="miterLimit" @update:model-value="(value) => setProp({ strokeMiterLimit: value })" />
              </PropRow>
              <PropRow v-if="hasFill" label="Position">
                <div :class="SEGMENTED_CLASS" class="flex-1">
                  <button type="button" :class="SEGMENT_CLASS" title="Centered on the outline" :data-active="!outside || undefined" @click="setProp({ paintFirst: 'fill' })">Center</button>
                  <button type="button" :class="SEGMENT_CLASS" title="Behind the fill, so only the outer half shows" :data-active="outside || undefined" @click="setProp({ paintFirst: 'stroke' })">Outside</button>
                </div>
              </PropRow>
            </div>
          </PropPopover>
        </Popover>
      </template>
    </PropLayerRow>

    <!-- Stacked stroke layers, drawn under the stroke above them -->
    <PropLayerRow
      v-for="layer in strokeLayers"
      :key="layer.id"
      name="stroke layer"
      :visible="layer.visible !== false"
      @toggle="updateLayer(layer.id, { visible: layer.visible === false })"
      @remove="removeLayer(layer.id)"
    >
      <PropColor label="Stroke layer" :model-value="layer.stroke" @update:model-value="(stroke) => updateLayer(layer.id, { stroke })">
        <template #end>
          <PropNumber
            :icon="StrokeWeightIcon"
            title="Layer weight"
            class="w-[60px] flex-none rounded-none border-0 bg-transparent px-1.5 hover:border-0 focus-within:bg-transparent"
            :min="0"
            :max="500"
            :precision="1"
            :model-value="layer.strokeWidth"
            @update:model-value="(strokeWidth) => updateLayer(layer.id, { strokeWidth })"
          />
        </template>
      </PropColor>
      <template #actions>
        <Popover>
          <PopoverTrigger as-child>
            <button type="button" :class="ICON_BUTTON_CLASS" title="Layer settings" aria-label="Stroke layer settings"><SlidersHorizontal /></button>
          </PopoverTrigger>
          <PropPopover title="Stroke layer">
            <div :class="POPOVER_SECTION_CLASS">
              <PropRow label="Join">
                <div :class="SEGMENTED_CLASS" class="flex-1">
                  <button
                    v-for="join in JOINS"
                    :key="join.value"
                    type="button"
                    :class="SEGMENT_CLASS"
                    :title="`${join.label} join`"
                    :aria-label="`${join.label} join`"
                    :data-active="(layer.strokeLineJoin || 'round') === join.value || undefined"
                    @click="updateLayer(layer.id, { strokeLineJoin: join.value })"
                  ><component :is="join.icon" /></button>
                </div>
              </PropRow>
              <PropRow label="Offset">
                <PropNumber prefix="X" title="Horizontal offset" :min="-500" :max="500" :model-value="layer.isSkew ? layer.offsetX ?? 0 : 0" @update:model-value="(value) => setLayerOffset(layer, value, layer.isSkew ? layer.offsetY ?? 0 : 0)" />
                <PropNumber prefix="Y" title="Vertical offset" :min="-500" :max="500" :model-value="layer.isSkew ? layer.offsetY ?? 0 : 0" @update:model-value="(value) => setLayerOffset(layer, layer.isSkew ? layer.offsetX ?? 0 : 0, value)" />
              </PropRow>
            </div>
          </PropPopover>
        </Popover>
      </template>
    </PropLayerRow>
  </PanelSection>
</template>

<script lang="ts" setup>
import { computed } from 'vue'
import { Plus, SlidersHorizontal } from 'lucide-vue-next'
import { Popover, PopoverTrigger } from '@/components/ui/popover'
import {
  PanelSection, PropRow, PropNumber, PropColor, PropIconButton, PropPopover, PropLayerRow,
  StrokeWeightIcon, JoinMiterIcon, JoinRoundIcon, JoinBevelIcon, CapButtIcon, CapSquareIcon, CapRoundIcon,
  ICON_BUTTON_CLASS, SEGMENTED_CLASS, SEGMENT_CLASS, POPOVER_SECTION_CLASS,
} from '@/components/PropertyPanel'
import type { EffectItem } from '@/types/common'
import {
  EFFECT_STROKE, supportsPaintLayer, isPaintHidden, hiddenPaint, hidePaint, showPaint, dropHiddenPaint,
} from '@/extension/effects/paintLayers'
import { useLayerElement, newStrokeLayer, isTextElement } from './layers'

const JOINS = [
  { label: 'Miter', value: 'miter', icon: JoinMiterIcon },
  { label: 'Round', value: 'round', icon: JoinRoundIcon },
  { label: 'Bevel', value: 'bevel', icon: JoinBevelIcon },
] as const

const CAPS = [
  { label: 'Flat', value: 'butt', icon: CapButtIcon },
  { label: 'Square', value: 'square', icon: CapSquareIcon },
  { label: 'Round', value: 'round', icon: CapRoundIcon },
] as const

const { element, live, layersOf, redraw, addLayer, updateLayer, removeLayer } = useLayerElement()

const strokeLayers = computed(() => layersOf(EFFECT_STROKE))
const canStack = computed(() => supportsPaintLayer(element.value, 'stroke'))

const primaryHidden = computed(() => isPaintHidden(element.value, 'stroke'))
const hasPrimary = computed(() => {
  const target = element.value
  if (!target) return false
  return primaryHidden.value || (!!target.stroke && (target.strokeWidth ?? 0) > 0)
})
const primaryColor = computed(() => {
  const value = primaryHidden.value ? hiddenPaint(element.value, 'stroke') : element.value?.stroke
  return typeof value === 'string' && value ? value : '#000000'
})
// `live` holds the scaled width while a text is being resized
const primaryWidth = computed(() => live.value.strokeWidth ?? element.value?.strokeWidth ?? 1)

const isEmpty = computed(() => !hasPrimary.value && strokeLayers.value.length === 0)
const canAdd = computed(() => !hasPrimary.value || canStack.value)

/** Images have no fill to put the stroke behind */
const hasFill = computed(() => !!element.value && String(element.value.type).toLowerCase() !== 'image')

const dashArray = computed(() => element.value?.strokeDashArray ?? null)
const isDashed = computed(() => !!dashArray.value?.length)
const dash = computed(() => Number(dashArray.value?.[0] ?? 6))
const gap = computed(() => Number(dashArray.value?.[1] ?? dashArray.value?.[0] ?? 6))
const lineCap = computed(() => element.value?.strokeLineCap ?? 'butt')
const lineJoin = computed(() => element.value?.strokeLineJoin ?? 'miter')
const miterLimit = computed(() => element.value?.strokeMiterLimit ?? 4)
const outside = computed(() => element.value?.paintFirst === 'stroke')

const setProp = (props: Record<string, unknown>) => {
  element.value?.set(props as any)
  redraw()
}

const addStroke = () => {
  const target = element.value
  if (!target) return
  if (!hasPrimary.value) {
    // Text strokes sit behind the glyphs (an outline); shapes keep a centered stroke
    target.set({ stroke: '#000000', strokeWidth: 1, ...(isTextElement(target) ? { paintFirst: 'stroke' } : {}) } as any)
    redraw()
    return
  }
  if (!canStack.value) return
  // A layer goes under the others, so make it wider than all of them
  const widest = Math.max(primaryWidth.value, ...strokeLayers.value.map((layer) => layer.strokeWidth || 0))
  addLayer(newStrokeLayer(Math.round(widest + 4)))
}

const removePrimary = () => {
  const target = element.value
  if (!target) return
  dropHiddenPaint(target, 'stroke')
  target.set({ stroke: null, strokeWidth: 0, strokeDashArray: null, paintFirst: 'fill' } as any)
  redraw()
}

const togglePrimary = async () => {
  const target = element.value
  if (!target) return
  if (primaryHidden.value) await showPaint(target, 'stroke')
  else hidePaint(target, 'stroke')
  redraw()
}

const setPrimaryColor = async (stroke: string) => {
  const target = element.value
  if (!target) return
  // Editing a hidden stroke shows it again
  if (primaryHidden.value) await showPaint(target, 'stroke')
  target.set({ stroke })
  redraw()
}

const setPrimaryWidth = (strokeWidth: number) => {
  if (!Number.isFinite(strokeWidth)) return
  setProp({ strokeWidth: Math.max(0, strokeWidth) })
}

const setDashed = (dashed: boolean) => {
  setProp({ strokeDashArray: dashed ? [dash.value, gap.value] : null })
}

const setDash = (nextDash: number, nextGap: number) => {
  setProp({ strokeDashArray: [Math.max(1, nextDash), Math.max(0, nextGap)] })
}

const setLayerOffset = (layer: EffectItem, offsetX: number, offsetY: number) => {
  updateLayer(layer.id, { offsetX, offsetY, isSkew: offsetX !== 0 || offsetY !== 0 })
}
</script>
