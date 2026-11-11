<template>
  <div class="text-xs" :class="wide ? 'columns-1 gap-3 lg:columns-2 [&>*]:mb-3 [&>*]:break-inside-avoid' : inPanel ? '' : 'space-y-3'">
    <SettingsCard title="Text">
      <div class="grid grid-cols-2 gap-2">
        <Field label="Size (px)" :icon="ALargeSmall">
          <!-- Figma's number field: scrub sideways, type, or pick a preset -->
          <PropNumber
            :model-value="round(s.fontSize)"
            :options="FONT_SIZES"
            :min="MATH_FONT_SIZE.min"
            :max="MATH_FONT_SIZE.max"
            :precision="1"
            aria-label="Font size"
            @update:model-value="setSize"
          />
        </Field>
        <ColorField label="Color" :icon="Palette" :model-value="s.color" @update:model-value="(c) => set('color', c, true)" />
      </div>
      <div class="grid grid-cols-2 gap-2">
        <Field label="Weight" :icon="Bold">
          <Dropdown :model-value="String(s.weight)" :options="WEIGHTS" @update="(v: string) => set('weight', Number(v) as MathWeight)" />
        </Field>
        <Field label="Style" :icon="Sigma">
          <Dropdown :model-value="s.display ? 'display' : 'inline'" :options="MODES" @update="(v: string) => set('display', v === 'display')" />
        </Field>
      </div>
      <SliderField label="Line spacing" :icon="ArrowUpDown" :model-value="Math.round(s.lineSpacing * 100)" :min="50" :max="300" :step="5" suffix="%" @update="(v) => set('lineSpacing', v / 100, true)" />
    </SettingsCard>

    <SettingsCard title="Background">
      <div class="flex items-end gap-2">
        <ColorField class="flex-1" label="Fill" :icon="PaintBucket" :model-value="s.background" @update:model-value="(c) => set('background', c, true)" />
        <button type="button" :class="TEXT_BUTTON_CLASS" :disabled="!s.background" @click="set('background', '')"><span>None</span></button>
      </div>
      <SliderField label="Corner radius" :icon="SquareRoundCorner" :model-value="s.radius" :min="0" :max="80" suffix="px" @update="(v) => set('radius', v, true)" />
      <SliderField label="Padding" :icon="SquareDashed" :model-value="s.padding" :min="0" :max="120" suffix="px" @update="(v) => set('padding', v, true)" />
    </SettingsCard>
  </div>
</template>

<script lang="ts" setup>
import { computed } from 'vue'
import { ALargeSmall, ArrowUpDown, Bold, PaintBucket, Palette, Sigma, SquareDashed, SquareRoundCorner } from 'lucide-vue-next'
import ColorField from '@/views/Editor/CanvasRight/Components/ColorField.vue'
import SettingsCard from '@/components/ChartEditor/SettingsCard.vue'
import { PropNumber, TEXT_BUTTON_CLASS, useCompactPanel } from '@/components/PropertyPanel'
import { Dropdown, Field, SliderField } from '@/components/ChartEditor/fields'
import type { MathStyle, MathWeight } from '@/utils/math/types'
import { MATH_FONT_SIZE } from '@/utils/math/style'

const props = withDefaults(defineProps<{
  mathStyle: MathStyle
  /** Flow the cards into columns (wide editor area). */
  wide?: boolean
}>(), {
  wide: false,
})

/** `live`: a drag / typing update; callers may batch history for these. */
const emit = defineEmits<{ 'update:style': [style: MathStyle, live: boolean] }>()

const FONT_SIZES = [12, 16, 20, 24, 28, 32, 36, 40, 48, 56, 64, 72, 96, 120, 144, 200]
const WEIGHTS = [
  { value: '0', label: 'Regular' },
  { value: '1', label: 'Medium' },
  { value: '2', label: 'Bold' },
  { value: '3', label: 'Heavy' },
]
const MODES = [
  { value: 'display', label: 'Display' },
  { value: 'inline', label: 'Inline' },
]

const s = computed(() => props.mathStyle)

const set = <K extends keyof MathStyle>(key: K, value: MathStyle[K], live = false) => {
  emit('update:style', { ...props.mathStyle, [key]: value }, live)
}

const round = (v: number) => Math.round(v * 10) / 10

const setSize = (value: number | string) => {
  const n = Number(value)
  if (Number.isFinite(n) && n > 0) set('fontSize', Math.min(MATH_FONT_SIZE.max, Math.max(MATH_FONT_SIZE.min, n)), true)
}

// Flat sections in the right sidebar sit flush, without gaps between them
const inPanel = useCompactPanel()
</script>
