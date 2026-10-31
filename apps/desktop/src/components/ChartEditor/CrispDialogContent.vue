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
    <!-- Fade only: a scale / slide animation would leave text on a transformed layer.
         select-none: labels and headings shouldn't highlight like a web page; inputs and textareas stay selectable. -->
    <DialogContent
      v-bind="forwarded"
      :style="placement"
      :class="cn(
        'fixed z-50 border bg-background shadow-lg outline-none select-none sm:rounded-lg duration-200 data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0',
        props.class,
      )"
    >
      <slot />
      <DialogClose
        class="absolute right-4 top-4 rounded-sm opacity-70 ring-offset-background transition-opacity hover:opacity-100 focus:outline-none focus:ring-2 focus:ring-ring focus:ring-offset-2 disabled:pointer-events-none"
      >
        <X class="h-4 w-4" />
        <span class="sr-only">Close</span>
      </DialogClose>
    </DialogContent>
  </DialogPortal>
</template>
