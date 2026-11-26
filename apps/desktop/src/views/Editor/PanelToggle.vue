<template>
  <!--
    The left panel's fold handle: a slim tab built into the panel's outer edge
    (flush against it while open, against the rail once folded), drawn in the
    panel's own colours with the same hairline, so it reads as part of the
    sidebar rather than something floating over the canvas. The chevron shows
    which way the panel will go; the hit area reaches past the tab so it is easy
    to catch. Clicking a rail tab still opens and closes the panel as well.
  -->
  <button
    type="button"
    class="group relative flex h-12 w-[14px] cursor-pointer items-center justify-center rounded-r-[7px] border border-l-0 border-prop-divider bg-prop-panel text-prop-icon shadow-[2px_0_6px_rgba(0,0,0,0.1)] transition-colors duration-150 before:absolute before:-inset-y-2 before:-right-2 before:left-0 hover:text-prop-value focus-visible:text-prop-value focus-visible:outline-none active:scale-[0.96] dark:shadow-[2px_0_6px_rgba(0,0,0,0.35)]"
    :title="label"
    :aria-label="label"
    :aria-expanded="open"
    @click="emit('toggle')"
  >
    <!-- The hover tone is translucent, so it sits over the solid panel colour instead of replacing it -->
    <span class="pointer-events-none absolute inset-0 rounded-r-[inherit] bg-prop-hover opacity-0 transition-opacity duration-150 group-hover:opacity-100 group-focus-visible:opacity-100" />
    <component :is="icon" class="relative h-3 w-3 shrink-0 stroke-[2.25]" />
  </button>
</template>

<script lang="ts" setup>
import { computed } from 'vue'
import { ChevronLeft, ChevronRight } from 'lucide-vue-next'

const props = defineProps<{
  /** The panel is open (the handle will fold it away) */
  open: boolean
  /** What the panel is called, for the hint */
  name?: string
}>()

const emit = defineEmits<{ toggle: [] }>()

/** Open, the arrow points the way the panel folds; folded, it points back out */
const icon = computed(() => (props.open ? ChevronLeft : ChevronRight))
const label = computed(() => `${props.open ? 'Hide' : 'Show'} ${props.name ?? 'panel'}`)
</script>
