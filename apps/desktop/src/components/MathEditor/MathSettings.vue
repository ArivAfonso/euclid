<template>
  <div class="text-xs" :class="wide ? 'columns-1 gap-3 lg:columns-2 [&>*]:mb-3 [&>*]:break-inside-avoid' : 'space-y-3'">
    <SettingsCard title="Text">
      <div class="grid grid-cols-2 gap-2">
        <Field label="Size (px)" :icon="ALargeSmall">
          <NumberComboBox :model-value="round(s.fontSize)" :options="FONT_SIZES" @update:model-value="setSize" />
        </Field>
        <ColorField label="Color" :icon="Palette" :model-value="s.color" @update:model-value="(c) => set('color', c, true)" />
      </div>
      <div class="grid grid-cols-2 gap-2">
        <Field label="Weight" :icon="Bold">
          <Select :model-value="String(s.weight)" @update:model-value="(v) => v && set('weight', Number(v) as MathWeight)">
            <SelectTrigger class="h-7 text-[11px] border border-input hover:bg-accent"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem v-for="opt in WEIGHTS" :key="opt.value" :value="opt.value" class="text-xs py-1">{{ opt.label }}</SelectItem>
            </SelectContent>
          </Select>
        </Field>
        <Field label="Style" :icon="Sigma">
          <Select :model-value="s.display ? 'display' : 'inline'" @update:model-value="(v) => v && set('display', v === 'display')">
            <SelectTrigger class="h-7 text-[11px] border border-input hover:bg-accent"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem v-for="opt in MODES" :key="opt.value" :value="opt.value" class="text-xs py-1">{{ opt.label }}</SelectItem>
            </SelectContent>
          </Select>
        </Field>
      </div>
      <SliderField label="Line spacing" :icon="ArrowUpDown" :model-value="Math.round(s.lineSpacing * 100)" :min="50" :max="300" :step="5" suffix="%" @update="(v) => set('lineSpacing', v / 100, true)" />
    </SettingsCard>

    <SettingsCard title="Background">
      <div class="flex items-end gap-2">
        <ColorField class="flex-1" label="Fill" :icon="PaintBucket" :model-value="s.background" @update:model-value="(c) => set('background', c, true)" />
        <Button variant="outline" size="sm" class="h-8 px-2 text-[11px]" :disabled="!s.background" @click="set('background', '')">None</Button>
      </div>
      <SliderField label="Corner radius" :icon="SquareRoundCorner" :model-value="s.radius" :min="0" :max="80" suffix="px" @update="(v) => set('radius', v, true)" />
      <SliderField label="Padding" :icon="SquareDashed" :model-value="s.padding" :min="0" :max="120" suffix="px" @update="(v) => set('padding', v, true)" />
    </SettingsCard>
  </div>
</template>

<script lang="ts" setup>
import { computed } from 'vue'
import { ALargeSmall, ArrowUpDown, Bold, PaintBucket, Palette, Sigma, SquareDashed, SquareRoundCorner } from 'lucide-vue-next'
import { Button } from '@/components/ui/button'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import NumberComboBox from '@/components/NumberComboBox.vue'
import ColorField from '@/views/Editor/CanvasRight/Components/ColorField.vue'
import SettingsCard from '@/components/ChartEditor/SettingsCard.vue'
import { Field, SliderField } from '@/components/ChartEditor/fields'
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

const setSize = (value: string) => {
  const n = Number(value)
  if (Number.isFinite(n) && n > 0) set('fontSize', Math.min(MATH_FONT_SIZE.max, Math.max(MATH_FONT_SIZE.min, n)), true)
}
</script>
