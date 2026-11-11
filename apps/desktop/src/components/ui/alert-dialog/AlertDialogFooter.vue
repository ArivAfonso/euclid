<script setup lang="ts">
import type { HTMLAttributes } from "vue"
import { cn } from "@/lib/utils"

interface Props {
  class?: HTMLAttributes["class"]
}

const props = defineProps<Props>()
</script>

<template>
  <div :class="cn(
      '-mx-4 -mb-4 flex items-center justify-end gap-2 border-t border-prop-divider px-4 py-3',
      '[&_button]:h-7 [&_button]:rounded-[5px] [&_button]:px-3 [&_button]:text-[11px] [&_button]:font-medium',
      '[&_button.border]:border-prop-border [&_button.border]:bg-transparent [&_button.border:hover]:bg-prop-hover',
      props.class,
    )">
    <slot />
  </div>
</template>
