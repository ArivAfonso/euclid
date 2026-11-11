<template>
  <!-- The formula library, like the asset lists in the left sidebar: a search field, then grey preview cards by group -->
  <div class="flex min-h-0 flex-col gap-3">
    <PropSearch v-model="query" class="flex-none" placeholder="Search formulas" @keydown.stop />
    <div class="min-h-0 flex-1 space-y-4 overflow-y-auto pr-1 [&::-webkit-scrollbar]:w-1">
      <section v-for="group in visibleGroups" :key="group.id">
        <h4 class="mb-1.5 text-[11px] font-medium text-prop-label select-none">{{ group.label }}</h4>
        <div class="grid gap-1.5">
          <button
            v-for="item in group.templates"
            :key="item.id"
            type="button"
            :class="CARD_CLASS"
            :data-active="item.latex === modelValue || undefined"
            :title="`${item.name} — click to use`"
            @click="emit('pick', item.latex)"
          >
            <MathThumb :latex="item.latex" class="h-11 rounded-[3px] text-prop-value" :max-font-size="15" />
            <span class="truncate px-0.5 text-[11px] leading-4 text-prop-value">{{ item.name }}</span>
          </button>
        </div>
      </section>
      <p v-if="!visibleGroups.length" class="py-6 text-center text-[11px] text-prop-label">No formula matches “{{ query }}”.</p>
    </div>
  </div>
</template>

<script lang="ts" setup>
import { computed, ref } from 'vue'
import { PropSearch, THUMB_CLASS } from '@/components/PropertyPanel'
import { cn } from '@/lib/utils'
import { MATH_LIBRARY } from '@/utils/math/library'
import MathThumb from './MathThumb.vue'

defineProps<{ modelValue: string }>()
const emit = defineEmits<{ pick: [latex: string] }>()

/** A preview card: grey box, hairline on hover, and the formula in use ringed (never blue) */
const CARD_CLASS = cn(THUMB_CLASS, 'flex w-full flex-col gap-0.5 p-1 text-left')

const query = ref('')

const visibleGroups = computed(() => {
  const q = query.value.trim().toLowerCase()
  if (!q) return MATH_LIBRARY
  return MATH_LIBRARY
    .map((g) => ({
      ...g,
      templates: g.templates.filter((t) =>
        [t.name, g.label, t.latex, ...(t.keywords ?? [])].some((text) => text.toLowerCase().includes(q)),
      ),
    }))
    .filter((g) => g.templates.length)
})
</script>
