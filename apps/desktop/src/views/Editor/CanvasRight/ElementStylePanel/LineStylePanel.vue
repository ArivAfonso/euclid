<template>
  <div class="line-style-panel">
    <ElementPosition/>
    <ElementOpacity />

    <!-- A line is all stroke: its paint and weight, its path, its two ends (like Figma's) -->
    <PanelSection title="Stroke">
      <PropRow>
        <PropColor label="Line color" alpha :model-value="strokeColor" @update:model-value="updateStrokeColor" />
        <template #trailing>
          <Popover>
            <PopoverTrigger as-child>
              <button type="button" :class="ICON_BUTTON_CLASS" title="Stroke settings" aria-label="Stroke settings"><SlidersHorizontal /></button>
            </PopoverTrigger>
            <PropPopover title="Stroke settings">
              <div :class="POPOVER_SECTION_CLASS">
                <PropRow label="Style">
                  <div :class="SEGMENTED_CLASS" class="flex-1">
                    <button
                      v-for="option in STYLE_OPTIONS"
                      :key="option.value"
                      type="button"
                      :class="SEGMENT_CLASS"
                      :data-active="lineStyle === option.value || undefined"
                      @click="lineStyle = Number(option.value); changeLineStyle()"
                    >{{ option.label }}</button>
                  </div>
                </PropRow>
                <PropRow v-if="lineStyle === 1" label="Dash">
                  <PropNumber
                    title="Dash length"
                    :min="1"
                    :max="100"
                    :model-value="dashLength"
                    @update:model-value="(value) => { dashLength = value; changeDashLength() }"
                  />
                </PropRow>
              </div>
              <div :class="POPOVER_SECTION_CLASS">
                <PropRow label="Join">
                  <div :class="SEGMENTED_CLASS" class="flex-1">
                    <button
                      v-for="join in JOIN_STYLES"
                      :key="join.value"
                      type="button"
                      :class="SEGMENT_CLASS"
                      :title="`${join.label} corner`"
                      :aria-label="`${join.label} corner`"
                      :data-active="lineJoin === join.value || undefined"
                      @click="changeLineJoin(join.value)"
                    ><component :is="join.icon" /></button>
                  </div>
                </PropRow>
              </div>
            </PropPopover>
          </Popover>
        </template>
      </PropRow>

      <PropRow>
        <PropField label="Weight">
          <PropNumber
            :icon="StrokeWeightIcon"
            title="Line width"
            :min="1"
            :max="200"
            :model-value="handleElement.strokeWidth"
            @update:model-value="(value) => changeStrokeWidth(value, false)"
            @commit="(value) => changeStrokeWidth(value, true)"
          />
        </PropField>
        <!-- Straight segments, elbowed or a Bezier curve through the same points -->
        <PropField label="Path">
          <PropSelect
            aria-label="Path"
            :model-value="curveType"
            :options="CURVE_OPTIONS"
            @update:model-value="(val) => changeCurveType(val as LineCurveType)"
          />
        </PropField>
        <template #trailing><span class="w-6" /></template>
      </PropRow>

      <PropRow>
        <PropField label="Start point">
          <PropSelect
            aria-label="Start point"
            :model-value="handleElement.startStyle || 'none'"
            :options="END_OPTIONS"
            @update:model-value="(val) => changeLineMode(val as LinePoint, 'start')"
          >
            <template #trigger>
              <span class="flex min-w-0 items-center gap-1.5"><ArrowLeftFromLine class="h-3.5 w-3.5 shrink-0 stroke-[1.5] text-prop-icon" /><SelectValue /></span>
            </template>
          </PropSelect>
        </PropField>
        <PropField label="End point">
          <PropSelect
            aria-label="End point"
            :model-value="handleElement.endStyle || 'none'"
            :options="END_OPTIONS"
            @update:model-value="(val) => changeLineMode(val as LinePoint, 'end')"
          >
            <template #trigger>
              <span class="flex min-w-0 items-center gap-1.5"><ArrowRightFromLine class="h-3.5 w-3.5 shrink-0 stroke-[1.5] text-prop-icon" /><SelectValue /></span>
            </template>
          </PropSelect>
        </PropField>
        <template #trailing><span class="w-6" /></template>
      </PropRow>
    </PanelSection>

    <ElementShadow :hasShadow="hasShadow"/>
  </div>
</template>

<script lang="ts" setup>
import { useMainStore, useTemplatesStore } from '@/store'
import useCanvas from '@/views/Canvas/useCanvas'
import { Polyline, type LineCurveType } from '@/extension/object/Polyline'
import { storeToRefs } from 'pinia'
import { computed, ref, watch } from 'vue'
import ElementPosition from '../Components/ElementPosition.vue'
import ElementShadow from '../Components/ElementShadow.vue'
import ElementOpacity from '../Components/ElementOpacity.vue'
import { LinePoint } from '@/types/elements'
import { SelectValue } from '@/components/ui/select'
import { Popover, PopoverTrigger } from '@/components/ui/popover'
import {
  PanelSection, PropRow, PropField, PropNumber, PropColor, PropSelect, PropPopover, StrokeWeightIcon,
  JoinMiterIcon, JoinRoundIcon, JoinBevelIcon,
  ICON_BUTTON_CLASS, SEGMENTED_CLASS, SEGMENT_CLASS, POPOVER_SECTION_CLASS,
} from '@/components/PropertyPanel'
import { ArrowLeftFromLine, ArrowRightFromLine, SlidersHorizontal } from 'lucide-vue-next'

const STYLE_OPTIONS = [
  { label: 'Solid', value: 0 },
  { label: 'Dashed', value: 1 },
]
const CURVE_OPTIONS = [
  { label: 'Straight segments', value: 'straight' },
  { label: 'Elbowed', value: 'elbow' },
  { label: 'Bezier curve', value: 'bezier' },
]
const JOIN_STYLES = [
  { label: 'Miter', value: 'miter', icon: JoinMiterIcon },
  { label: 'Round', value: 'round', icon: JoinRoundIcon },
  { label: 'Bevel', value: 'bevel', icon: JoinBevelIcon },
] as const
const END_OPTIONS = [
  { label: 'None', value: 'none' },
  { label: 'Arrow', value: 'arrow' },
  { label: 'Dot', value: 'dot' },
]

const mainStore = useMainStore()
const templatesStore = useTemplatesStore()
const { canvasObject } = storeToRefs(mainStore)
const [ canvas ] = useCanvas()
const handleElement = computed(() => canvasObject.value as Polyline)
const hasShadow = computed(() => handleElement.value?.shadow ? true : false)
const strokeColor = computed(() => String(handleElement.value?.stroke ?? ''))
const lineStyle = ref<number>(handleElement.value?.strokeDashArray ? 1 : 0)
const dashLength = ref<number>((handleElement.value?.strokeDashArray?.[0] as number) || 6)
watch(handleElement, (element) => {
  lineStyle.value = element?.strokeDashArray ? 1 : 0
  dashLength.value = (element?.strokeDashArray?.[0] as number) || 6
})
const curveType = ref<LineCurveType>(handleElement.value?.curveType ?? 'straight')
watch(handleElement, (element) => { curveType.value = element?.curveType ?? 'straight' })

type LineJoin = 'round' | 'miter' | 'bevel'
const lineJoin = ref<LineJoin>((handleElement.value?.strokeLineJoin as LineJoin) ?? 'miter')
watch(handleElement, (element) => { lineJoin.value = (element?.strokeLineJoin as LineJoin) ?? 'miter' })

/** The corner style also shapes the line's two ends: round → round, miter → square, bevel → flat. */
const LINE_CAP_FOR_JOIN = { round: 'round', miter: 'square', bevel: 'butt' } as const

const changeLineJoin = (value: LineJoin) => {
  if (!handleElement.value) return
  lineJoin.value = value
  updateTemplateElement({ strokeLineJoin: value, strokeLineCap: LINE_CAP_FOR_JOIN[value] })
}

const changeCurveType = (value: LineCurveType) => {
  const element = handleElement.value
  if (!element || typeof element.setCurveType !== 'function') return
  element.setCurveType(value)
  curveType.value = element.curveType
  lineJoin.value = element.strokeLineJoin as LineJoin
  updateTemplateElement({ curveType: element.curveType, points: element.points, left: element.left, top: element.top, strokeLineJoin: element.strokeLineJoin, strokeLineCap: element.strokeLineCap })
}

const changeStrokeWidth = (strokeWidth: number, commit: boolean) => {
  if (!handleElement.value) return
  handleElement.value.set({ strokeWidth })
  if (commit) updateTemplateElement({ strokeWidth })
  else canvas.renderAll()
}

const updateStrokeColor = (color: string) => {
  if (!handleElement.value) return
  handleElement.value.stroke = color
  updateTemplateElement({stroke: color})
}

const changeLineStyle = () => {
  if (!handleElement.value) return
  const strokeDashArray = lineStyle.value === 1 ? [dashLength.value, dashLength.value] : null
  handleElement.value.set({strokeDashArray})
  updateTemplateElement({strokeDashArray})
}

const changeDashLength = () => {
  if (!handleElement.value || lineStyle.value !== 1) return
  const strokeDashArray: [number, number] = [dashLength.value, dashLength.value]
  handleElement.value.set({strokeDashArray})
  updateTemplateElement({strokeDashArray})
}

const changeLineMode = (value: LinePoint | 'none', mode: 'start' | 'end') => {
  if (!handleElement.value) return
  const actualValue = value === 'none' ? '' : value
  handleElement.value.setLineMode(actualValue, mode)
  let options: Record<string, any> = { 'startStyle': actualValue }
  if (mode === 'end') {
    options = {'endStyle': actualValue }
  }
  updateTemplateElement(options)
}

const updateTemplateElement = (options: Record<string, any>) => {
  canvas.renderAll()
  templatesStore.modifedElement(handleElement.value, options)
}

</script>

<style lang="scss" scoped>
.line-style-panel {
  user-select: none;
}
</style>