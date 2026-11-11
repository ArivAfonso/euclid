<template>
  <!-- Corner radius: one value, or each corner on its own -->
  <PropRow label="Corners">
    <template v-if="!useIndividual">
      <PropNumber
        :icon="SquareRoundCorner"
        title="Corner radius"
        :min="0"
        :max="maxRadius || 200"
        :disabled="maxRadius === 0"
        :model-value="uniformValue"
        @update:model-value="onUniformChange"
      />
      <span class="flex-1" />
    </template>
    <div v-else class="grid min-w-0 flex-1 grid-cols-2 gap-x-1 gap-y-0.5">
      <PropNumber
        v-for="corner in CORNERS"
        :key="corner.key"
        :prefix="corner.short"
        :title="corner.label"
        :min="0"
        :max="maxRadius || 200"
        :disabled="maxRadius === 0"
        :model-value="corners[corner.key]"
        @update:model-value="(value) => onCornerChange(corner.key, value)"
      />
    </div>
    <template #trailing>
      <PropIconButton
        :label="useIndividual ? 'Same radius for all corners' : 'Set each corner separately'"
        :active="useIndividual"
        @click="useIndividual ? setUniform() : setIndividual()"
      >
        <Scan />
      </PropIconButton>
    </template>
  </PropRow>
</template>

<script lang="ts" setup>
import { ref, watch } from 'vue'
import { PropRow, PropNumber, PropIconButton } from '@/components/PropertyPanel'
import { Scan, SquareRoundCorner } from 'lucide-vue-next'

export interface CornerValues {
  tl: number
  tr: number
  bl: number
  br: number
}

const CORNERS: { key: keyof CornerValues; short: string; label: string }[] = [
  { key: 'tl', short: '↖', label: 'Top left radius' },
  { key: 'tr', short: '↗', label: 'Top right radius' },
  { key: 'bl', short: '↙', label: 'Bottom left radius' },
  { key: 'br', short: '↘', label: 'Bottom right radius' },
]

const props = defineProps<{
  maxRadius: number
  modelValue: { uniform: number; corners: CornerValues; individual: boolean }
}>()

const emit = defineEmits<{
  (e: 'update:modelValue', value: { uniform: number; corners: CornerValues; individual: boolean }): void
}>()

const useIndividual = ref(props.modelValue.individual)
const uniformValue = ref(props.modelValue.uniform)
const corners = ref<CornerValues>({ ...props.modelValue.corners })

watch(() => props.modelValue, (val) => {
  useIndividual.value = val.individual
  uniformValue.value = val.uniform
  corners.value = { ...val.corners }
}, { deep: true })

const setUniform = () => {
  useIndividual.value = false
  emitUpdate()
}

const setIndividual = () => {
  // When switching to individual, pre-fill all corners with the uniform value
  corners.value = { tl: uniformValue.value, tr: uniformValue.value, bl: uniformValue.value, br: uniformValue.value }
  useIndividual.value = true
  emitUpdate()
}

const clamp = (v: number) => Math.max(0, Math.min(Math.round(v), props.maxRadius || 200))

const onUniformChange = (value: number) => {
  uniformValue.value = clamp(value)
  emitUpdate()
}

const onCornerChange = (key: keyof CornerValues, value: number) => {
  corners.value[key] = clamp(value)
  emitUpdate()
}

const emitUpdate = () => {
  emit('update:modelValue', {
    uniform: uniformValue.value,
    corners: { ...corners.value },
    individual: useIndividual.value,
  })
}
</script>
