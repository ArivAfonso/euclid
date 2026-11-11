<template>
  <!--
    A settings panel floating beside the sidebar, like Figma's "Stroke
    settings" or effect panels, on the same frosted glass as the context menu
    (see .glass): a header (title, or custom content such as a
    type dropdown or tabs) with a close button, then blocks of label-left
    rows separated by hairlines (wrap each block in POPOVER_SECTION_CLASS).
    Use inside a <Popover>, in place of its content.
  -->
  <PopoverContent
    :side="side"
    :align="align"
    sticky="always"
    data-tip-scope
    :side-offset="sideOffset"
    :collision-padding="COLLISION_PADDING"
    :class="cn(
      'prop-panel prop-popover flex max-h-[calc(100vh-48px)] flex-col overflow-hidden rounded-[13px] border glass p-0 text-prop-value shadow-[0_8px_28px_rgba(0,0,0,0.16),0_1px_3px_rgba(0,0,0,0.08)]',
      props.class,
    )"
    :style="{ width: `${width}px` }"
    @open-auto-focus.prevent
  >
    <header class="flex h-11 shrink-0 items-center gap-2 border-b border-prop-divider pl-4 pr-2">
      <div class="flex min-w-0 flex-1 items-center gap-2">
        <slot name="header">
          <h3 class="truncate text-[11px] font-semibold text-prop-title select-none">{{ title }}</h3>
        </slot>
      </div>
      <PopoverClose as-child>
        <button type="button" :class="ICON_BUTTON_CLASS" aria-label="Close"><X /></button>
      </PopoverClose>
    </header>
    <div class="min-h-0 flex-1 divide-y divide-prop-divider overflow-y-auto overscroll-contain [&::-webkit-scrollbar]:w-1">
      <slot />
    </div>
  </PopoverContent>
</template>

<script lang="ts" setup>
import type { HTMLAttributes } from 'vue'
import { PopoverClose, type PopoverContentProps } from 'reka-ui'
import { X } from 'lucide-vue-next'
import { PopoverContent } from '@/components/ui/popover'
import { cn } from '@/lib/utils'
import { ICON_BUTTON_CLASS } from './styles'
import { providePropInline } from './context'

const props = withDefaults(defineProps<{
  title?: string
  width?: number
  side?: PopoverContentProps['side']
  align?: PopoverContentProps['align']
  sideOffset?: number
  class?: HTMLAttributes['class']
}>(), {
  title: '',
  width: 240,
  side: 'left',
  align: 'start',
  sideOffset: 12,
})

// The Electron titlebar (32px, z-index 1000) paints over popovers, so keep clear of it.
const COLLISION_PADDING = { top: 40, right: 8, bottom: 8, left: 8 }

// Rows inside a settings panel put their label on the left
providePropInline()
</script>
