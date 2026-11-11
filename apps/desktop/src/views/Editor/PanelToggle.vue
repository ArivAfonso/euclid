<template>
  <!--
    The left panel's fold handle: a slim grip on the panel's edge that stays
    quiet (a short 4px pill) until it's pointed at, then widens into a small
    handle showing which way the panel will go. The hit area is larger than
    the grip, so it's easy to catch. Clicking a rail tab still opens and
    closes the panel as well.
  -->
  <button
    type="button"
    class="group flex h-14 w-5 cursor-pointer items-center justify-center rounded-full focus-visible:outline-none"
    :title="label"
    :aria-label="label"
    :aria-expanded="open"
    @click="emit('toggle')"
  >
    <!--
      Solid colours with a dark hairline inside a light halo: the grip sits over
      both the light canvas and the dark editor, and a translucent --prop-*
      tone disappears on one of them.
    -->
    <span
      class="flex h-9 w-[5px] items-center justify-center overflow-hidden rounded-full bg-neutral-500 shadow-[0_0_0_1px_rgba(0,0,0,0.4),0_0_0_2px_rgba(255,255,255,0.55)] transition-all duration-200 ease-out dark:bg-neutral-700 dark:shadow-[0_0_0_1px_rgba(0,0,0,0.7),0_0_0_2px_rgba(0,0,0,0.35)] group-hover:h-11 group-hover:w-[18px] group-hover:bg-prop-panel group-hover:shadow-[0_0_0_1px_rgba(0,0,0,0.4),0_0_0_2px_rgba(255,255,255,0.55),0_2px_8px_rgba(0,0,0,0.28)] group-focus-visible:h-11 group-focus-visible:w-[18px] group-focus-visible:bg-prop-panel group-focus-visible:shadow-[0_0_0_1px_rgba(0,0,0,0.4),0_0_0_2px_rgba(255,255,255,0.55),0_2px_8px_rgba(0,0,0,0.28)] dark:group-hover:bg-neutral-800 dark:group-hover:shadow-[0_0_0_1px_rgba(0,0,0,0.7),0_0_0_2px_rgba(0,0,0,0.35),0_2px_8px_rgba(0,0,0,0.5)] dark:group-focus-visible:bg-neutral-800 dark:group-focus-visible:shadow-[0_0_0_1px_rgba(0,0,0,0.7),0_0_0_2px_rgba(0,0,0,0.35),0_2px_8px_rgba(0,0,0,0.5)] group-active:scale-95"
    >
      <component
        :is="icon"
        class="h-3 w-3 shrink-0 stroke-[2.25] text-prop-value opacity-0 transition-opacity duration-150 group-hover:opacity-100 group-focus-visible:opacity-100"
      />
    </span>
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
