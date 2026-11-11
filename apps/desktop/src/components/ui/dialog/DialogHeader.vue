<script setup lang="ts">
import type { HTMLAttributes } from "vue"
import { cn } from "@/lib/utils"

const props = defineProps<{
  class?: HTMLAttributes["class"]
}>()
</script>

<template>
  <!-- A bar across the top of the dialog (it cancels the dialog's padding), clear of the close button -->
  <div
    :class="cn('-mx-4 -mt-4 flex min-h-10 flex-col justify-center gap-0.5 border-b border-prop-divider px-4 py-2.5 pr-12 text-left', props.class)"
  >
    <slot />
  </div>
</template>
