<template>
  <!--
    The sidebar's slider: a ring thumb on a white-filled track with a ruler of
    tick marks beneath. On a labelled row its value is read out on the label
    line (see SliderHeader); anywhere else it keeps an editable number beside it.
  -->
  <div :class="cn('flex min-w-0 flex-1 items-start gap-2', props.class)">
    <SliderWithTicks
      class="min-w-0 flex-1"
      :model-value="[clamped]"
      :min="min"
      :max="max"
      :step="step"
      :tick-step="tickStep"
      :label-multiplier="multiplier"
      :integer-labels="integerLabels"
      :disabled="disabled"
      @update:model-value="(value) => value && value[0] !== undefined && emit('update:modelValue', value[0])"
      @value-commit="(value) => value[0] !== undefined && emit('commit', value[0])"
    />
    <PropNumber
      v-if="!inHeader"
      class="w-[58px] flex-none"
      :model-value="clamped * multiplier"
      :suffix="suffix"
      :min="min * multiplier"
      :max="max * multiplier"
      :step="numberStep"
      :precision="precision"
      :disabled="disabled"
      :aria-label="ariaLabel"
      @update:model-value="(value) => emit('update:modelValue', value / multiplier)"
      @commit="(value) => emit('commit', value / multiplier)"
    />
  </div>
</template>

<script lang="ts" setup>
import { computed, onBeforeUnmount, watchEffect, type HTMLAttributes } from 'vue'
import SliderWithTicks from '@/components/ui/slider/SliderWithTicks.vue'
import { niceTickStep } from '@/utils/sliderTicks'
import { cn } from '@/lib/utils'
import PropNumber from './PropNumber.vue'
import { useSliderHeader } from './context'

const props = withDefaults(defineProps<{
  modelValue: number
  min?: number
  max?: number
  step?: number
  /** Scale for the value and the ruler: 100 shows 0–1 as 0–100 */
  multiplier?: number
  suffix?: string
  precision?: number
  /** Ruler spacing in shown units (90 for a -180°–180° hue); picked automatically when left out */
  tickStep?: number
  disabled?: boolean
  ariaLabel?: string
  class?: HTMLAttributes['class']
}>(), {
  min: 0,
  max: 100,
  step: 1,
  multiplier: 1,
  precision: 0,
})

const emit = defineEmits<{
  'update:modelValue': [value: number]
  commit: [value: number]
}>()

const clamped = computed(() => {
  const value = Number.isFinite(props.modelValue) ? props.modelValue : props.min
  return Math.min(props.max, Math.max(props.min, value))
})

const numberStep = computed(() => {
  const scaled = props.step * props.multiplier
  return scaled >= 1 ? Math.round(scaled) : scaled
})

// The ruler: clean marks over the scaled range (a 0–1 slider shown as 0–100 reads 0, 20 … 100)
const scaledTickStep = computed(() => props.tickStep ?? niceTickStep(props.min * props.multiplier, props.max * props.multiplier))
const tickStep = computed(() => scaledTickStep.value === undefined ? undefined : scaledTickStep.value / props.multiplier)
const integerLabels = computed(() => scaledTickStep.value !== undefined && Number.isInteger(scaledTickStep.value))

// The value goes on the label line when the row has one (and this is its only slider)
const header = useSliderHeader()
if (header) {
  header.count.value++
  onBeforeUnmount(() => { header.count.value-- })
}
const inHeader = computed(() => !!header && header.visible.value && header.count.value === 1)
watchEffect(() => {
  if (header && inHeader.value) {
    header.text.value = `${Number((clamped.value * props.multiplier).toFixed(props.precision))}${props.suffix ?? ''}`
  }
})
onBeforeUnmount(() => { if (header && inHeader.value) header.text.value = '' })
</script>
