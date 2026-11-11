<template>
  <!-- The hint of the control under the pointer, in the same look as the other tooltips -->
  <Teleport to="body">
    <div
      v-if="tip"
      role="tooltip"
      class="pointer-events-none fixed z-50 max-w-[260px] overflow-hidden rounded-md border glass px-3 py-1.5 text-xs text-popover-foreground shadow-md"
      :style="position"
    >{{ tip.text }}</div>
  </Teleport>
</template>

<script lang="ts" setup>
import { computed } from 'vue'
import type { SidebarTip } from './useSidebarTooltip'

const props = defineProps<{ tip: SidebarTip | null }>()

const position = computed(() => {
  const tip = props.tip
  if (!tip) return undefined
  return 'left' in tip
    ? { top: `${tip.top}px`, left: `${tip.left}px` }
    : { top: `${tip.top}px`, right: `${tip.right}px` }
})
</script>
