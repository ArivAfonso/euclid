<script setup lang="ts" generic="T extends string">
import { SEGMENTED_CLASS, SEGMENT_CLASS } from '@/components/PropertyPanel'

/** Single-choice row of options, drawn like the sidebar's segmented controls */
const props = defineProps<{
  modelValue: T
  options: readonly { value: T; label: string }[]
  label: string
  disabled?: boolean
}>()

const emit = defineEmits<{ 'update:modelValue': [value: T] }>()
</script>

<template>
  <div
    role="radiogroup"
    :aria-label="props.label"
    :aria-disabled="props.disabled"
    :class="[SEGMENTED_CLASS, 'w-full', { 'opacity-50': props.disabled }]"
  >
    <button
      v-for="option in props.options"
      :key="option.value"
      type="button"
      role="radio"
      :aria-checked="props.modelValue === option.value"
      :data-active="props.modelValue === option.value || undefined"
      :disabled="props.disabled"
      :class="[SEGMENT_CLASS, 'disabled:cursor-not-allowed']"
      @click="emit('update:modelValue', option.value)"
    >
      {{ option.label }}
    </button>
  </div>
</template>
