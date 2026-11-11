<script setup lang="ts">
import type { DialogDescriptionProps } from "reka-ui"
import type { HTMLAttributes } from "vue"
import { DialogDescription, useForwardPropsEmits } from "reka-ui"
import { cn } from "@/lib/utils"

const props = defineProps<DialogDescriptionProps & { class?: HTMLAttributes["class"] }>()

const forwarded = useForwardPropsEmits(props, {})
</script>

<template>
  <DialogDescription
    v-bind="forwarded"
    :class="cn('text-[11px] leading-4 text-prop-label', props.class)"
  >
    <slot />
  </DialogDescription>
</template>
