<template>
  <TooltipProvider>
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

defineProps<{ label: string; active?: boolean; compact?: boolean; disabled?: boolean }>()
const emit = defineEmits<{ click: [] }>()
</script>
