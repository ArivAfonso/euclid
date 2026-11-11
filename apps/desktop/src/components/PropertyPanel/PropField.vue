<template>
  <!--
    A labelled field inside a row of several (Figma's "Opacity | Corner
    radius"): its own label above it, so each half of the row is named. Led by
    the label's icon, with a slider's value read out at the right end.
  -->
  <div :class="cn('flex min-w-0 flex-1 flex-col', props.class)">
    <span class="flex h-5 items-center gap-1.5 text-[11px] text-prop-label select-none" :title="label">
      <component :is="labelIcon" v-if="labelIcon" class="h-3 w-3 shrink-0 stroke-[1.5] text-prop-icon" />
      <span class="min-w-0 truncate">{{ label }}</span>
      <span v-if="valueText" class="ml-auto shrink-0 pl-2 font-mono text-[10px] tabular-nums">{{ valueText }}</span>
    </span>
    <div class="flex min-w-0 items-center gap-2">
      <slot />
    </div>
  </div>
</template>

<script lang="ts" setup>
import { computed, type Component, type HTMLAttributes } from 'vue'
import { cn } from '@/lib/utils'
import { provideSliderHeader } from './context'
import { iconForLabel, useLabelIcons } from './labelIcons'

const props = defineProps<{
  label: string
  /** A lucide icon before the label; the right sidebar picks one from the label text when this is left out */
  icon?: Component
  class?: HTMLAttributes['class']
}>()

const showIcons = useLabelIcons()
const labelIcon = computed(() => props.icon ?? (showIcons && props.label ? iconForLabel(props.label) : undefined))

// A slider in this field reads its value out on the label line
const header = provideSliderHeader(() => true)
const valueText = computed(() => (header.count.value === 1 ? header.text.value : ''))
</script>
