<template>
  <!-- In the compact right sidebar: a borderless icon button -->
  <PropIconButton v-if="inPanel" class="w-full" :label="label" :active="active" :disabled="disabled" @click="emit('click')">
    <slot />
  </PropIconButton>

  <TooltipProvider v-else>
    <Tooltip>
      <TooltipTrigger as-child>
        <Button
          :variant="active ? 'secondary' : 'outline'"
          size="sm"
          :class="[compact ? 'h-7 px-0' : 'h-8 px-0', active ? 'ring-1 ring-primary/40 text-foreground' : 'text-muted-foreground']"
          class="w-full"
          :disabled="disabled"
          :aria-label="label"
          :aria-pressed="active === undefined ? undefined : active"
          @click="emit('click')"
        >
          <slot />
        </Button>
      </TooltipTrigger>
      <TooltipContent side="bottom" class="text-xs">{{ label }}</TooltipContent>
    </Tooltip>
  </TooltipProvider>
</template>

<script lang="ts" setup>
import { Button } from '@/components/ui/button'
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip'
import { PropIconButton, useCompactPanel } from '@/components/PropertyPanel'

withDefaults(defineProps<{ label: string; active?: boolean; compact?: boolean; disabled?: boolean }>(), {
  active: undefined,
})
const emit = defineEmits<{ click: [] }>()

// Inside the right sidebar every icon button takes the sidebar's look
const inPanel = useCompactPanel()
</script>
