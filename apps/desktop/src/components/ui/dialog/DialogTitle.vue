<script setup lang="ts">
import type { DialogTitleProps } from "reka-ui"
import type { HTMLAttributes } from "vue"
import { reactiveOmit } from "@vueuse/core"
import { DialogTitle, useForwardProps } from "reka-ui"
import { cn } from "@/lib/utils"

const props = defineProps<DialogTitleProps & { class?: HTMLAttributes["class"] }>()

const delegatedProps = reactiveOmit(props, "class")

const forwardedProps = useForwardProps(delegatedProps)
</script>

<template>
  <!-- The modal heading: serif and light, led by a small red dot -->
  <DialogTitle
    v-bind="forwardedProps"
    :class="
      cn(
        'flex items-center gap-2 text-2xl font-extralight text-foreground',
        props.class,
      )
    "
    style="font-family: 'Editorial New', serif;"
  >
    <span class="h-2 w-2 shrink-0 rounded-sm bg-red-600" aria-hidden="true" />
    <slot />
  </DialogTitle>
</template>
