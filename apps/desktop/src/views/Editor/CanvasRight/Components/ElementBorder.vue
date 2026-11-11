<template>
  <PanelSection v-if="handleElement" title="Stroke">
    <template #actions>
      <PropIconButton v-if="!enabled" label="Add stroke" @click="addStroke"><Plus /></PropIconButton>
      <PropIconButton v-else label="Remove stroke" @click="removeStroke"><Minus /></PropIconButton>
    </template>

    <template v-if="enabled">
      <PropRow label="Color">
        <PropColor label="Stroke color" alpha :model-value="strokeColor" @update:model-value="updateStrokeColor" />
        <template #trailing><span class="w-6" /></template>
      </PropRow>
      <PropRow label="Weight">
        <PropNumber
          :icon="StrokeWeightIcon"
          title="Stroke width"
          :min="0"
          :max="200"
          :model-value="strokeWidth"
          @update:model-value="updateStrokeWidth"
        />
        <div class="flex shrink-0 items-center gap-0.5">
          <PropIconButton
            v-for="join in JOIN_STYLES"
            :key="join.value"
            :label="`${join.label} corner`"
            :active="lineJoin === join.value"
            @click="updateStrokeLineJoin(join.value)"
          >
            <component :is="join.icon" />
          </PropIconButton>
        </div>
        <template #trailing><span class="w-6" /></template>
      </PropRow>
    </template>
  </PanelSection>
</template>

<script lang="ts" setup>
import { computed, ref, watch } from 'vue'
import { storeToRefs } from 'pinia'
import { useMainStore } from '@/store'
import { TextboxElement } from '@/types/canvas'
import useCanvas from '@/views/Canvas/useCanvas'
import {
  PanelSection, PropRow, PropNumber, PropColor, PropIconButton, StrokeWeightIcon,
  JoinMiterIcon, JoinRoundIcon, JoinBevelIcon,
} from '@/components/PropertyPanel'
import { Minus, Plus } from 'lucide-vue-next'

defineProps<{ hasStroke?: boolean }>()

const JOIN_STYLES = [
  { label: 'Miter', value: 'miter', icon: JoinMiterIcon },
  { label: 'Round', value: 'round', icon: JoinRoundIcon },
  { label: 'Bevel', value: 'bevel', icon: JoinBevelIcon },
]

const [ canvas ] = useCanvas()
const { canvasObject } = storeToRefs(useMainStore())

const handleElement = computed(() => canvasObject.value as TextboxElement)

const enabled = ref(false)
const strokeColor = ref('#000000')
const strokeWidth = ref(1)
const lineJoin = ref('miter')

const syncFromElement = () => {
  const element = handleElement.value
  enabled.value = !!element?.stroke && (element.strokeWidth ?? 0) > 0
  strokeColor.value = typeof element?.stroke === 'string' && element.stroke ? element.stroke : '#000000'
  strokeWidth.value = element?.strokeWidth || 1
  lineJoin.value = (element?.strokeLineJoin as string) || 'miter'
}

watch(handleElement, syncFromElement, { immediate: true })

const updateStrokeColor = (stroke: string) => {
  if (!handleElement.value) return
  strokeColor.value = stroke
  handleElement.value.set({ stroke })
  if ((handleElement.value.strokeWidth ?? 0) <= 0) {
    handleElement.value.set({ strokeWidth: 1, paintFirst: 'stroke' })
  }
  canvas.renderAll()
}

const updateStrokeWidth = (value: number) => {
  if (!handleElement.value) return
  strokeWidth.value = value
  handleElement.value.set({ strokeWidth: value })
  if (value > 0 && !handleElement.value.stroke) {
    handleElement.value.set({ stroke: strokeColor.value, paintFirst: 'stroke' })
  }
  if (value === 0) {
    handleElement.value.set({ paintFirst: 'fill' })
  }
  canvas.renderAll()
}

const updateStrokeLineJoin = (value: string) => {
  if (!handleElement.value) return
  lineJoin.value = value
  handleElement.value.set({ strokeLineJoin: value as CanvasLineJoin, dirty: true })
  canvas.renderAll()
}

const addStroke = () => {
  if (!handleElement.value) return
  enabled.value = true
  handleElement.value.set({ stroke: strokeColor.value, strokeWidth: strokeWidth.value || 1, paintFirst: 'stroke' })
  canvas.renderAll()
}

const removeStroke = () => {
  if (!handleElement.value) return
  enabled.value = false
  handleElement.value.set({ stroke: null, strokeWidth: 0, paintFirst: 'fill' })
  canvas.renderAll()
}
</script>
