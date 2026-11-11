<template>
  <!--
    A compact "which ones are used" picker for the sidebar: the trigger sums
    it up (All · 5, 3 of 5, None) and the menu lists every item with a check,
    so a long list of series or categories never takes over the panel.
  -->
  <DropdownMenu>
    <DropdownMenuTrigger as-child>
      <button
        type="button"
        :aria-label="ariaLabel"
        :disabled="!items.length"
        class="flex h-6 w-full min-w-0 items-center justify-between gap-1 rounded-[5px] border border-transparent bg-prop-box pl-2 pr-1.5 text-[11px] text-prop-select outline-none hover:border-prop-border focus-visible:border-prop-border-strong disabled:opacity-50 data-[state=open]:border-prop-border-strong"
      >
        <span class="truncate">{{ summary }}</span>
        <ChevronDown class="h-3 w-3 shrink-0 text-prop-icon" />
      </button>
    </DropdownMenuTrigger>
    <DropdownMenuContent align="start" class="max-h-72 min-w-[max(var(--reka-dropdown-menu-trigger-width),180px)] overflow-y-auto">
      <div class="flex items-center justify-end gap-0.5 px-1 pb-1">
        <button type="button" :class="LINK_CLASS" @click="emit('all', true)">All</button>
        <button type="button" :class="LINK_CLASS" @click="emit('all', false)">None</button>
      </div>
      <DropdownMenuSeparator />
      <DropdownMenuCheckboxItem
        v-for="item in items"
        :key="item.index"
        :model-value="item.included"
        class="gap-2 py-1 text-xs"
        @update:model-value="(on) => emit('toggle', item.index, on === true)"
        @select="(event: Event) => event.preventDefault()"
      >
        <span v-if="item.color" class="h-2 w-2 shrink-0 rounded-full" :style="{ background: item.color }" />
        <span class="truncate">{{ item.label }}</span>
      </DropdownMenuCheckboxItem>
    </DropdownMenuContent>
  </DropdownMenu>
</template>

<script lang="ts" setup>
import { computed } from 'vue'
import { ChevronDown } from 'lucide-vue-next'
import {
  DropdownMenu, DropdownMenuCheckboxItem, DropdownMenuContent, DropdownMenuSeparator, DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import type { ChipItem } from './ChipList.vue'

const props = defineProps<{
  items: ChipItem[]
  ariaLabel?: string
}>()

const emit = defineEmits<{
  toggle: [index: number, include: boolean]
  all: [include: boolean]
}>()

const LINK_CLASS = 'h-5 rounded-[4px] px-1.5 text-[11px] text-prop-label transition-colors hover:bg-prop-hover hover:text-prop-value'

const summary = computed(() => {
  const total = props.items.length
  if (!total) return 'None yet'
  const used = props.items.filter((item) => item.included).length
  if (used === total) return `All · ${total}`
  if (!used) return 'None'
  return `${used} of ${total}`
})
</script>
