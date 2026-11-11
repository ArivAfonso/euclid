<template>
  <TooltipProvider :delay-duration="400">
    <Tooltip>
      <TooltipTrigger as-child>
        <button
          type="button"
          :disabled="disabled"
          :aria-label="label"
          :aria-pressed="active === undefined ? undefined : active"
          :data-active="active || undefined"
          :class="cn(ICON_BUTTON_CLASS, props.class)"
          @click="emit('click', $event)"
        >
          <slot />
        </button>
      </TooltipTrigger>
      <TooltipContent :side="side" class="text-xs">{{ label }}</TooltipContent>
    </Tooltip>
  </TooltipProvider>
</template>

<script lang="ts" setup>
import type { HTMLAttributes } from 'vue'
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip'
import { cn } from '@/lib/utils'
import { ICON_BUTTON_CLASS } from './styles'

const props = withDefaults(defineProps<{
  label: string
  active?: boolean
  disabled?: boolean
  side?: 'top' | 'bottom' | 'left' | 'right'
  class?: HTMLAttributes['class']
}>(), {
  active: undefined,
  side: 'bottom',
})

const emit = defineEmits<{ click: [event: MouseEvent] }>()
</script>
