<template>
  <!--
    Figma's dropdown: an outlined box as wide as its column, the value on the
    left and the chevron at the far end.
  -->
  <div :class="cn('flex min-w-0 flex-1 items-center', props.class)">
    <Select
      :model-value="modelValue as any"
      :disabled="disabled"
      @update:model-value="(value) => value !== undefined && value !== null && emit('update:modelValue', value as any)"
    >
      <SelectTrigger
        :aria-label="ariaLabel"
        :class="cn(
          'h-6 w-full min-w-0 justify-between gap-1 rounded-[5px] border border-transparent bg-prop-box py-0 pl-2 pr-1.5 text-[11px] text-prop-select shadow-none ring-0',
          'hover:border-prop-border focus:ring-0 focus-visible:border-prop-border-strong data-[state=open]:border-prop-border-strong',
          '[&>span]:truncate [&>svg]:h-3 [&>svg]:w-3 [&>svg]:shrink-0 [&>svg]:stroke-[2] [&>svg]:text-prop-icon [&>svg]:opacity-100',
          triggerClass,
        )"
      >
        <slot name="trigger"><SelectValue :placeholder="placeholder" /></slot>
      </SelectTrigger>
      <SelectContent>
        <SelectItem
          v-for="option in options"
          :key="String(option.value)"
          :value="option.value as any"
          class="py-1 text-xs text-prop-select"
        >{{ option.label }}</SelectItem>
      </SelectContent>
    </Select>
  </div>
</template>

<script lang="ts" setup>
import type { HTMLAttributes } from 'vue'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { cn } from '@/lib/utils'

export type PropOption = { label: string; value: string | number }

const props = defineProps<{
  modelValue?: string | number | null
  options: PropOption[]
  placeholder?: string
  disabled?: boolean
  ariaLabel?: string
  class?: HTMLAttributes['class']
  /** Extra classes for the trigger button itself */
  triggerClass?: HTMLAttributes['class']
}>()

const emit = defineEmits<{ 'update:modelValue': [value: string | number] }>()
</script>
