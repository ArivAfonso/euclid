<template>
  <div class="flex min-h-0 flex-col gap-2">
    <div class="relative">
      <Search class="pointer-events-none absolute left-2 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
      <Input v-model="query" placeholder="Search chart types" class="h-8 pl-7 text-xs" @keydown.stop />
    </div>
    <div class="min-h-0 flex-1 overflow-y-auto pr-1 space-y-3">
      <section v-for="group in visibleGroups" :key="group.id">
        <h4 class="mb-1.5 text-[10px] font-bold uppercase tracking-wide text-muted-foreground">{{ group.label }}</h4>
        <div class="grid gap-1.5" :style="{ gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))` }">
          <button
            v-for="preset in group.presets"
            :key="preset.id"
            type="button"
            class="group flex flex-col gap-1 rounded-md border p-1 text-left transition-colors"
            :class="preset.id === modelValue ? 'border-primary ring-1 ring-primary/40 bg-primary/5' : 'border-border hover:border-primary/50'"
            :title="`${preset.name}: ${preset.description}`"
            @click="emit('update:modelValue', preset.id)"
          >
            <ChartThumb :preset-id="preset.id" :palette="palette" />
            <span class="truncate px-0.5 text-[10px] font-medium leading-tight text-foreground">{{ preset.name }}</span>
          </button>
        </div>
      </section>
      <p v-if="!visibleGroups.length" class="py-6 text-center text-xs text-muted-foreground">No chart type matches “{{ query }}”.</p>
    </div>
  </div>
</template>

<script lang="ts" setup>
import { computed, ref } from 'vue'
import { Search } from 'lucide-vue-next'
import { Input } from '@/components/ui/input'
import { CHART_GROUPS, CHART_PRESETS } from '@/utils/chart/presets'
import { CHART_KINDS } from '@/utils/chart/kinds'
import ChartThumb from './ChartThumb.vue'

withDefaults(defineProps<{ modelValue: string; palette?: string; columns?: number }>(), {
  palette: undefined,
  columns: 2,
})
const emit = defineEmits<{ 'update:modelValue': [id: string] }>()

const query = ref('')

const visibleGroups = computed(() => {
  const q = query.value.trim().toLowerCase()
  return CHART_GROUPS
    .map((g) => ({
      ...g,
      presets: CHART_PRESETS.filter((p) => p.group === g.id).filter((p) =>
        !q || [p.name, p.description, CHART_KINDS[p.kind].label, ...(p.keywords ?? [])].some((t) => t.toLowerCase().includes(q)),
      ),
    }))
    .filter((g) => g.presets.length)
})
</script>
