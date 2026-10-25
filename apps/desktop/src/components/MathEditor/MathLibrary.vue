<template>
  <div class="flex min-h-0 flex-col gap-2">
    <div class="relative">
      <Search class="pointer-events-none absolute left-2 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
      <Input v-model="query" placeholder="Search formulas" class="h-8 pl-7 text-xs" @keydown.stop />
    </div>
    <div class="min-h-0 flex-1 space-y-3 overflow-y-auto pr-1">
      <section v-for="group in visibleGroups" :key="group.id">
        <h4 class="mb-1.5 text-[10px] font-bold uppercase tracking-wide text-muted-foreground">{{ group.label }}</h4>
        <div class="grid gap-1.5">
          <button
            v-for="item in group.templates"
            :key="item.id"
            type="button"
            class="group flex flex-col gap-0.5 rounded-md border p-1 text-left transition-colors"
            :class="item.latex === modelValue ? 'border-primary bg-primary/5 ring-1 ring-primary/40' : 'border-border hover:border-primary/50'"
            :title="`${item.name} — click to use`"
            @click="emit('pick', item.latex)"
          >
            <MathThumb :latex="item.latex" class="h-11 rounded bg-background text-foreground" :max-font-size="15" />
            <span class="truncate px-0.5 text-[10px] font-medium leading-tight text-foreground">{{ item.name }}</span>
          </button>
        </div>
      </section>
      <p v-if="!visibleGroups.length" class="py-6 text-center text-xs text-muted-foreground">No formula matches “{{ query }}”.</p>
    </div>
  </div>
</template>

<script lang="ts" setup>
import { computed, ref } from 'vue'
import { Search } from 'lucide-vue-next'
import { Input } from '@/components/ui/input'
import { MATH_LIBRARY } from '@/utils/math/library'
import MathThumb from './MathThumb.vue'

defineProps<{ modelValue: string }>()
const emit = defineEmits<{ pick: [latex: string] }>()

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
