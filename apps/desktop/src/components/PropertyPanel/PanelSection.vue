<template>
  <!--
    One block of the property sidebar, like a section of Figma's inspector:
    a 40px header (title, then its actions on the right: add, settings ...)
    above the rows, and a hairline below. An `empty` section (a Fill with no
    fills yet ...) is just its header, with the title greyed out; clicking
    anywhere on that header adds, like the + does.
  -->
  <section :class="cn('border-b border-prop-divider px-4', !hasHeader ? 'py-3' : empty || !open ? 'pb-0' : 'pb-4', props.class)">
    <header
      v-if="hasHeader"
      class="flex h-10 items-center gap-1"
      :class="(empty || collapsible) && 'cursor-pointer'"
      @click="onHeaderClick"
    >
      <button
        v-if="collapsible"
        type="button"
        class="-ml-1 flex h-5 w-4 shrink-0 items-center justify-center text-prop-icon hover:text-prop-value"
        :aria-expanded="open"
        :aria-label="open ? `Collapse ${title}` : `Expand ${title}`"
        @click.stop="open = !open"
      >
        <ChevronRight class="h-3 w-3 transition-transform" :class="open && 'rotate-90'" />
      </button>
      <h3
        class="min-w-0 flex-1 truncate text-[11px] font-semibold select-none"
        :class="empty ? 'text-prop-label' : 'text-prop-title'"
      >
        <slot name="title">{{ title }}</slot>
      </h3>
      <div v-if="$slots.actions" class="flex shrink-0 items-center gap-0.5" @click.stop>
        <slot name="actions" />
      </div>
    </header>
    <div v-show="open && !empty" class="space-y-2 empty:hidden">
      <slot />
    </div>
  </section>
</template>

<script lang="ts" setup>
import { computed, ref, useSlots, type HTMLAttributes } from 'vue'
import { ChevronRight } from 'lucide-vue-next'
import { cn } from '@/lib/utils'

const props = withDefaults(defineProps<{
  title?: string
  collapsible?: boolean
  defaultOpen?: boolean
  /** Nothing added yet: header only, title greyed, a click on it emits `add` */
  empty?: boolean
  class?: HTMLAttributes['class']
}>(), {
  title: '',
  collapsible: false,
  defaultOpen: true,
  empty: false,
})

const emit = defineEmits<{ add: [] }>()

const slots = useSlots()
const open = ref(props.collapsible ? props.defaultOpen : true)
const hasHeader = computed(() => !!props.title || !!slots.title || !!slots.actions)

const onHeaderClick = () => {
  if (props.empty) emit('add')
  else if (props.collapsible) open.value = !open.value
}
</script>
