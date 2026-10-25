<template>
  <div class="max-h-44 overflow-y-auto pr-1">
    <ToggleGroup type="multiple" variant="outline" class="flex flex-wrap justify-start gap-1.5" :model-value="selected" @update:model-value="onChange">
      <ToggleGroupItem
        v-for="item in items"
        :key="item.index"
        :value="String(item.index)"
        :title="item.label"
        class="h-7 max-w-full gap-1.5 rounded-full border-dashed border-neutral-200 bg-white px-2.5 text-[11px] font-normal text-muted-foreground dark:border-neutral-800 dark:bg-black/50 data-[state=on]:border-solid data-[state=on]:border-neutral-200 data-[state=on]:bg-white dark:data-[state=on]:border-neutral-700 dark:data-[state=on]:bg-black/50 data-[state=on]:text-foreground"
      >
        <Check v-if="item.included" class="!size-3 shrink-0 text-primary" />
        <span v-if="item.color" class="h-2 w-2 shrink-0 rounded-full" :class="item.included ? '' : 'opacity-40'" :style="{ background: item.color }"></span>
        <span class="truncate">{{ item.label }}</span>
        <span v-if="item.role" class="shrink-0 rounded bg-violet-500/15 px-1 text-[9px] font-semibold uppercase text-violet-700 dark:text-violet-300">{{ item.role }}</span>
      </ToggleGroupItem>
    </ToggleGroup>
  </div>
</template>

<script lang="ts" setup>
import { computed } from 'vue'
import { Check } from 'lucide-vue-next'
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group'

export interface ChipItem {
  index: number
  label: string
  included: boolean
  color?: string | null
  role?: string | null
}

/** Series, categories, columns or rows as pills: filled with a check when used, dashed when left out. */
const props = defineProps<{ items: ChipItem[] }>()
const emit = defineEmits<{ toggle: [index: number, include: boolean] }>()

const selected = computed(() => props.items.filter((item) => item.included).map((item) => String(item.index)))

const onChange = (values: unknown) => {
  const next = new Set(Array.isArray(values) ? values.map(String) : [])
  // One chip changes per click: find it.
  const changed = props.items.find((item) => next.has(String(item.index)) !== item.included)
  if (changed) emit('toggle', changed.index, !changed.included)
}
</script>
