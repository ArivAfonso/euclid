<script setup lang="ts">
import type { DialogContentEmits, DialogContentProps } from "reka-ui"
import type { HTMLAttributes } from "vue"
import { reactiveOmit } from "@vueuse/core"
import { X } from "lucide-vue-next"
import {
  DialogClose,
  DialogContent,
  DialogPortal,
  useForwardPropsEmits,
} from "reka-ui"
import { cn } from "@/lib/utils"

const props = defineProps<DialogContentProps & { class?: HTMLAttributes["class"] }>()
const emits = defineEmits<DialogContentEmits>()

const delegatedProps = reactiveOmit(props, "class")

const forwarded = useForwardPropsEmits(delegatedProps, emits)
</script>

<template>
  <DialogPortal>
    <!-- <DialogOverlay
      class="fixed inset-0 z-50 bg-black/80 data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0"
    /> -->
    <!--
      The property-sidebar look on the app's frosted glass (.glass .glass-panel,
      the large-surface variant, so the editor blurs through behind it): Inter
      at 11px, and a header / footer bar split off by hairlines (see
      components/PropertyPanel). prop-compact gives the plain inputs and
      dropdowns inside it the sidebar's field height.
    -->
    <DialogContent
      v-bind="forwarded"
      :class="
        cn(
          'prop-panel prop-compact fixed left-1/2 top-1/2 z-50 grid w-full max-w-lg -translate-x-1/2 -translate-y-1/2 gap-4 rounded-[8px] border glass glass-panel p-4 text-[11px] text-prop-value shadow-[0_12px_40px_rgba(0,0,0,0.28)] duration-200 data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0 data-[state=closed]:zoom-out-95 data-[state=open]:zoom-in-95 data-[state=closed]:slide-out-to-left-1/2 data-[state=closed]:slide-out-to-top-[48%] data-[state=open]:slide-in-from-left-1/2 data-[state=open]:slide-in-from-top-[48%]',
          props.class,
        )"
    >
      <slot />

      <DialogClose
        class="absolute right-3 top-3.5 flex h-6 w-6 items-center justify-center rounded-[5px] text-prop-icon transition-colors hover:bg-prop-hover hover:text-prop-value focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-inset focus-visible:ring-prop-border-strong disabled:pointer-events-none"
      >
        <X class="h-3.5 w-3.5 stroke-[1.5]" />
        <span class="sr-only">Close</span>
      </DialogClose>
    </DialogContent>
  </DialogPortal>
</template>
