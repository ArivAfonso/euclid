<template>
  <!--
    One row of the inspector, laid out like Figma's:
    - in the sidebar, the label sits above the controls ("Position" over X | Y),
      led by its icon, with a slider's value read out at the right end;
    - in a settings popover (or with `inline`), the label is a column on the left.
    The controls share the row (two fields split it in half) and an optional
    24px column at the end holds an icon (lock ratio, settings ...); rows with
    nothing there keep the column with an empty `trailing` slot so every
    field lines up (a slider's row doesn't: it runs the full width).
  -->
  <div v-if="isInline" :class="cn('flex min-h-6 items-center gap-2', props.class)">
    <span
      v-if="label || indent"
      class="flex w-[92px] shrink-0 items-center gap-1.5 text-[11px] text-prop-label select-none"
      :title="label"
    >
      <component :is="labelIcon" v-if="labelIcon" class="h-3 w-3 shrink-0 stroke-[1.5] text-prop-icon" />
      <span class="truncate">{{ label }}</span>
    </span>
    <div class="flex min-w-0 flex-1 items-center gap-2">
      <slot />
    </div>
    <div v-if="$slots.trailing" class="flex min-w-6 shrink-0 items-center justify-end gap-0.5">
      <slot name="trailing" />
    </div>
  </div>

  <div v-else class="flex min-w-0 flex-col">
    <div v-if="label" class="flex h-5 items-center gap-1.5 text-[11px] text-prop-label select-none">
      <span class="flex min-w-0 items-center gap-1.5" :title="label">
        <component :is="labelIcon" v-if="labelIcon" class="h-3 w-3 shrink-0 stroke-[1.5] text-prop-icon" />
        <span class="min-w-0 truncate">{{ label }}</span>
      </span>
      <span v-if="valueText" class="ml-auto shrink-0 pl-2 font-mono text-[10px] tabular-nums" :title="label">{{ valueText }}</span>
      <!-- An action on the label line itself (the "+" of a list), for rows with nothing else in them -->
      <span v-if="$slots['label-action']" class="-my-0.5 ml-auto flex shrink-0 items-center"><slot name="label-action" /></span>
    </div>
    <div v-if="$slots.default || $slots.trailing" :class="cn('flex min-h-6 min-w-0 items-center gap-2', props.class)">
      <div class="flex min-w-0 flex-1 items-center gap-2">
        <slot />
      </div>
      <div v-if="$slots.trailing && !valueText" class="flex min-w-6 shrink-0 items-center justify-end gap-0.5 self-end">
        <slot name="trailing" />
      </div>
    </div>
  </div>
</template>

<script lang="ts" setup>
import { computed, type Component, type HTMLAttributes } from 'vue'
import { cn } from '@/lib/utils'
import { usePropInline, provideSliderHeader } from './context'
import { iconForLabel, useLabelIcons } from './labelIcons'

const props = defineProps<{
  label?: string
  /** A lucide icon before the label; the right sidebar picks one from the label text when this is left out */
  icon?: Component
  /** Inline layout only: keep the (empty) label column, so the row lines up under labelled ones */
  indent?: boolean
  /** Label on the left instead of above (the default inside settings popovers) */
  inline?: boolean
  class?: HTMLAttributes['class']
}>()

const inlineContext = usePropInline()
const isInline = computed(() => props.inline || inlineContext)

const showIcons = useLabelIcons()
const labelIcon = computed(() => props.icon ?? (showIcons && props.label ? iconForLabel(props.label) : undefined))

// A slider on this row reads its value out on the label line
const header = provideSliderHeader(() => !!props.label && !isInline.value)
const valueText = computed(() => (header.visible.value && header.count.value === 1 ? header.text.value : ''))
</script>
