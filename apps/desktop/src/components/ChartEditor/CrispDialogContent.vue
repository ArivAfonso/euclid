<script setup lang="ts">
import type { DialogContentEmits, DialogContentProps } from 'reka-ui'
import type { HTMLAttributes } from 'vue'
import { computed } from 'vue'
import { reactiveOmit, useWindowSize } from '@vueuse/core'
import { X } from 'lucide-vue-next'
import { DialogClose, DialogContent, DialogPortal, useForwardPropsEmits } from 'reka-ui'
import { cn } from '@/lib/utils'

const props = withDefaults(defineProps<DialogContentProps & {
  class?: HTMLAttributes['class']
  /** Largest width in px … */
  maxWidth: number
  /** … and the share of the window width it may take. */
  widthRatio?: number
  /** Fixed height (largest px); leave out to size the dialog to its content. */
  maxHeight?: number
  heightRatio?: number
}>(), {
  class: undefined,
  widthRatio: 0.94,
  maxHeight: undefined,
  heightRatio: 0.94,
})
const emits = defineEmits<DialogContentEmits>()

const delegated = reactiveOmit(props, 'class', 'maxWidth', 'widthRatio', 'maxHeight', 'heightRatio')
const forwarded = useForwardPropsEmits(delegated, emits)

const { width: vw, height: vh } = useWindowSize()

/**
 * Place the dialog on whole pixels. The shared DialogContent centres with
 * translate(-50%, -50%), which lands on half pixels whenever the dialog's
 * size is odd, and Chromium then renders every bit of text in it blurry.
 */
const placement = computed(() => {
  const width = Math.floor(Math.min(props.maxWidth, vw.value * props.widthRatio))
  const left = Math.floor((vw.value - width) / 2)
  if (props.maxHeight === undefined) {
    return {
      width: `${width}px`,
      left: `${left}px`,
      top: `${Math.floor(vh.value * 0.08)}px`,
      maxHeight: `${Math.floor(vh.value * 0.84)}px`,
    }
  }
  const height = Math.floor(Math.min(props.maxHeight, vh.value * props.heightRatio))
  return {
    width: `${width}px`,
    height: `${height}px`,
    left: `${left}px`,
    top: `${Math.floor((vh.value - height) / 2)}px`,
  }
})
</script>

<template>
  <DialogPortal>
    <!-- On the app's frosted glass (.glass .glass-panel), like every dialog.
         Fade only: a scale / slide animation would leave text on a transformed layer.
         select-none: labels and headings shouldn't highlight like a web page; inputs and textareas stay selectable. -->
    <DialogContent
      v-bind="forwarded"
      :style="placement"
      :class="cn(
        'prop-panel prop-compact fixed z-50 rounded-[8px] border glass glass-panel text-[11px] text-prop-value shadow-[0_12px_40px_rgba(0,0,0,0.28)] outline-none select-none duration-200 data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0',
        props.class,
      )"
    >
      <slot />
      <DialogClose
        class="absolute right-3 top-3.5 z-10 flex h-6 w-6 items-center justify-center rounded-[5px] text-prop-icon transition-colors hover:bg-prop-hover hover:text-prop-value focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-inset focus-visible:ring-prop-border-strong disabled:pointer-events-none"
      >
        <X class="h-3.5 w-3.5 stroke-[1.5]" />
        <span class="sr-only">Close</span>
      </DialogClose>
    </DialogContent>
  </DialogPortal>
</template>
