<script setup lang="ts">
import type { PopoverContentProps } from 'reka-ui'
import type { HTMLAttributes } from 'vue'
import { PopoverContent } from '@/components/ui/popover'
import { cn } from '@/lib/utils'

/**
 * Popover panel for a ColorPicker, placed like the font dropdown: beside its
 * trigger (toward the canvas from the right panel) and slid along the window
 * edge instead of running off it. Taller than the window, it scrolls inside.
 */
const props = withDefaults(defineProps<{
  side?: PopoverContentProps['side']
  align?: PopoverContentProps['align']
  class?: HTMLAttributes['class']
}>(), {
  side: 'left',
  align: 'start',
})

// The desktop titlebar (32px, z-index 1000) paints over popovers, so keep clear of it.
// One object per instance: a fresh one each render would make the popover reposition.
const COLLISION_PADDING = { top: 40, right: 8, bottom: 8, left: 8 }
</script>

<template>
  <!--
    max-h is the window minus the top + bottom collision padding. With sticky="always"
    a side-placed popover can slide anywhere along that height, so this is exactly the
    room it has, and unlike the popover's available-height variable it is known on the
    first paint.

    The glass itself only clips; an inner div scrolls. WebKit (the macOS app)
    stops drawing backdrop-filter on an element that is its own scroll
    container, which left this popover flat instead of frosted. PropPopover
    is built the same way.
  -->
  <PopoverContent
    :side="props.side"
    :align="props.align"
    sticky="always"
    :side-offset="8"
    :collision-padding="COLLISION_PADDING"
    :class="cn(
      'flex w-[256px] flex-col overflow-hidden p-0 max-h-[calc(100vh-48px)]',
      props.class,
    )"
  >
    <div class="min-h-0 flex-1 overflow-y-auto overscroll-contain [&::-webkit-scrollbar]:w-1 [&::-webkit-scrollbar]:bg-transparent">
      <slot />
    </div>
  </PopoverContent>
</template>
