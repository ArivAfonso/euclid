<template>
  <!-- Rows for the generated (trianglify) grid fill, shared by element and page fills -->
  <PropRow label="Style">
    <PropSelect
      aria-label="Grid style"
      :model-value="mode"
      :options="MODE_OPTIONS"
      @update:model-value="(value) => emit('update:mode', String(value) as GridMode)"
    />
    <template #trailing>
      <PropIconButton label="Randomize" @click="emit('randomize')"><Shuffle /></PropIconButton>
    </template>
  </PropRow>
  <PropRow label="Strength">
    <PropSlider :model-value="strength" :min="0" :max="1" :step="0.01" :precision="2" @update:model-value="(value) => emit('update:strength', value)" />
    <template #trailing><span class="w-6" /></template>
  </PropRow>
  <PropRow label="Variance">
    <PropSlider :model-value="variance" :min="0" :max="1" :step="0.01" :precision="2" @update:model-value="(value) => emit('update:variance', value)" />
    <template #trailing><span class="w-6" /></template>
  </PropRow>
  <PropRow label="Cell size">
    <PropSlider :model-value="size" :min="0.1" :max="0.25" :step="0.01" :precision="2" @update:model-value="(value) => emit('update:size', value)" />
    <template #trailing><span class="w-6" /></template>
  </PropRow>
  <PropRow label="Colors">
    <div :class="SEGMENTED_CLASS" class="flex-1" role="tablist">
      <button
        v-for="tab in TABS"
        :key="tab.value"
        type="button"
        role="tab"
        :aria-selected="source === tab.value"
        :data-active="source === tab.value || undefined"
        :class="SEGMENT_CLASS"
        @click="source = tab.value"
      >{{ tab.label }}</button>
    </div>
    <template #trailing>
      <PropIconButton v-if="source === 'presets'" label="Random colors" @click="emit('randomColors')"><Dices /></PropIconButton>
      <PropIconButton v-else label="Add custom colors" @click="emit('addCustom')"><Plus /></PropIconButton>
    </template>
  </PropRow>
  <PropRow indent class="items-start">
    <div class="max-h-[132px] min-w-0 flex-1 space-y-1 overflow-y-auto py-1">
      <button
        v-for="(colors, index) in palettes"
        :key="index"
        type="button"
        class="flex h-4 w-full overflow-hidden rounded-[4px] ring-1 ring-inset ring-black/10 transition-opacity hover:opacity-80 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/50 dark:ring-white/10"
        :aria-label="`Use colors ${colors.join(', ')}`"
        @click="emit('pick', colors)"
      >
        <span v-for="color in colors" :key="color" class="h-full flex-1" :style="{ backgroundColor: color }" />
      </button>
      <p v-if="palettes.length === 0" class="py-1 text-[11px] text-prop-dim">No custom colors yet</p>
    </div>
    <template #trailing><span class="w-6" /></template>
  </PropRow>
</template>

<script lang="ts" setup>
import { computed, ref } from 'vue'
import { GridColorLibs } from '@/configs/colorGrid'
import { BackgroundFillGridMode } from '@/configs/background'
import { PropRow, PropSelect, PropSlider, PropIconButton, SEGMENTED_CLASS, SEGMENT_CLASS } from '@/components/PropertyPanel'
import { Dices, Plus, Shuffle } from 'lucide-vue-next'

type GridMode = 'interpolateLinear' | 'sparkle' | 'shadows'

const props = defineProps<{
  mode: GridMode
  strength: number
  variance: number
  size: number
  /** Custom palettes saved by the user */
  recent: string[][]
}>()

const emit = defineEmits<{
  'update:mode': [value: GridMode]
  'update:strength': [value: number]
  'update:variance': [value: number]
  'update:size': [value: number]
  pick: [colors: string[]]
  randomize: []
  randomColors: []
  addCustom: []
}>()

const MODE_OPTIONS = BackgroundFillGridMode.map((item) => ({ label: item.name, value: item.value }))
const TABS = [
  { label: 'Presets', value: 'presets' as const },
  { label: 'Custom', value: 'custom' as const },
]

const source = ref<'presets' | 'custom'>('presets')
const palettes = computed(() =>
  source.value === 'presets'
    ? GridColorLibs.map((item) => item.color)
    : props.recent.filter((colors) => colors.length > 0),
)
</script>
