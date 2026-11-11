<script setup lang="ts">
import { computed, ref } from 'vue'
import { useElementSize } from '@vueuse/core'
import Slider from './Slider.vue'

const props = withDefaults(defineProps<{
  modelValue?: number[]
  min?: number
  max?: number
  step?: number
  tickStep?: number
  labelInterval?: number
  integerLabels?: boolean
  labelMultiplier?: number
  showTicks?: boolean
  disabled?: boolean
  inverted?: boolean
  orientation?: 'horizontal' | 'vertical'
  dir?: 'ltr' | 'rtl'
  thumbAlignment?: 'contain' | 'overflow'
}>(), {
  min: 0,
  max: 100,
  step: 1,
  showTicks: true,
  orientation: 'horizontal',
})

const emit = defineEmits<{
  'update:modelValue': [value: number[]]
  'value-commit': [value: number[]]
}>()

const computedTickStep = computed(() => {
  if (props.tickStep) return props.tickStep
  const range = props.max - props.min
  const automaticStep = range <= 1
    ? 0.1
    : range <= 2
      ? 0.2
      : range <= 5
        ? 0.5
        : range <= 20
          ? 2
          : range <= 50
            ? 5
            : range <= 200
              ? 20
              : range <= 400
                ? 40
                : Math.ceil(range / 10)

  // Keep enough ticks to make the scale useful without overcrowding it.
  return Math.max(automaticStep, range / 8)
})

const computedLabelInterval = computed(() => {
  if (props.labelInterval) return props.labelInterval
  const range = props.max - props.min
  if (range <= 2) return 5
  if (range <= 5) return 5
  return 2
})

const ticks = computed(() => {
  const step = computedTickStep.value
  const result: { value: number; index: number }[] = []
  const start = Math.ceil(props.min / step) * step
  let idx = 0
  for (let i = start; i <= props.max + step * 0.001; i += step) {
    result.push({ value: Math.round(i * 1000) / 1000, index: idx })
    idx++
  }
  return result
})

const labelText = (value: number) => {
  const scaled = value * (props.labelMultiplier ?? 1)
  return String(props.integerLabels ? Math.round(scaled) : Math.round(scaled * 1000) / 1000)
}

/**
 * Labels are thinned to what fits: a slider squeezed next to a number box (the
 * settings popovers) gets a label on every 2nd, 3rd … mark instead of labels
 * printed over each other. Every mark is kept. Until the width is measured,
 * every label shows.
 */
const rulerEl = ref<HTMLElement | null>(null)
const { width: rulerWidth } = useElementSize(rulerEl)
const LABEL_CHAR_PX = 5.4 // 9px medium text
const LABEL_GAP_PX = 5
const RULER_INSET_PX = 16 // the 8px at each end, in line with the thumb's travel

const labelStride = computed(() => {
  if (ticks.value.length < 2 || rulerWidth.value <= 0) return 1
  const spacing = (rulerWidth.value - RULER_INSET_PX) / (ticks.value.length - 1)
  if (!(spacing > 0)) return ticks.value.length
  const widest = Math.max(...ticks.value.map((tick) => labelText(tick.value).length)) * LABEL_CHAR_PX + LABEL_GAP_PX
  return Math.max(1, Math.ceil(widest / spacing))
})
</script>

<template>
  <div class="space-y-1">
    <Slider
      :model-value="modelValue"
      :min="min"
      :max="max"
      :step="step"
      :disabled="disabled"
      :inverted="inverted"
      :orientation="orientation"
      :dir="dir"
      :thumbAlignment="thumbAlignment"
      @update:modelValue="(val: number[]) => emit('update:modelValue', val)"
      @value-commit="(val: number[]) => emit('value-commit', val)"
    />
    <span
      v-if="showTicks && ticks.length > 0"
      ref="rulerEl"
      aria-hidden="true"
      class="text-muted-foreground flex w-full items-center justify-between gap-1 px-[8px] text-[9px] font-medium leading-none"
    >
      <span
        v-for="tick in ticks"
        :key="tick.value"
        class="flex w-0 flex-col items-center justify-center gap-1"
      >
        <span class="bg-muted-foreground/70 w-px h-1" />
        <span
          v-if="tick.index % labelStride === 0"
          class="select-none"
        >{{ labelText(tick.value) }}</span>
      </span>
    </span>
  </div>
</template>
