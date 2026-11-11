<template>
  <div class="flex h-full flex-col">
    <div :class="PANEL_BAR_CLASS">
      <PropSearch v-model="searchTerm" placeholder="Search text styles" />
    </div>

    <div class="min-h-0 flex-1 overflow-y-auto">
      <PanelSection title="Add text">
        <div class="space-y-1">
          <button type="button" :class="ADD_TEXT_CLASS" @click="drawText(80)">
            <span class="text-[18px] font-semibold leading-6">Title Text</span>
          </button>
          <button type="button" :class="ADD_TEXT_CLASS" @click="drawText(60)">
            <span class="text-[14px] font-semibold leading-5">Subtitle Text</span>
          </button>
          <button type="button" :class="ADD_TEXT_CLASS" @click="drawText(36)">
            <span class="text-[12px] leading-4">Body Text</span>
          </button>
        </div>
      </PanelSection>

      <!-- Applies to everything added from this panel -->
      <PanelSection title="Text options">
        <PropRow label="Direction">
          <div :class="SEGMENTED_CLASS" class="flex-1" role="radiogroup" aria-label="Text direction">
            <button
              v-for="option in DIRECTIONS"
              :key="option.value"
              type="button"
              role="radio"
              :aria-checked="textStyle === option.value"
              :data-active="textStyle === option.value || undefined"
              :class="SEGMENT_CLASS"
              class="gap-1.5"
              @click="textStyle = option.value"
            >
              <component :is="option.icon" />
              <span class="truncate">{{ option.label }}</span>
            </button>
          </div>
        </PropRow>
        <label class="flex h-6 cursor-pointer items-center justify-between gap-2">
          <span class="text-[11px] text-prop-value select-none">Hollow text</span>
          <Switch v-model:checked="textHollow" :class="SMALL_SWITCH_CLASS" aria-label="Hollow text" />
        </label>
      </PanelSection>

      <PanelSection title="Text styles">
        <template #title>
          Text styles<span class="ml-1.5 font-normal tabular-nums text-prop-label" aria-hidden="true">{{ filteredPresets.length }}</span>
        </template>
        <div v-if="filteredPresets.length" class="grid grid-cols-2 gap-2">
          <button
            v-for="preset in filteredPresets"
            :key="preset.id"
            type="button"
            :class="TILE_CLASS"
            class="h-12 px-2"
            :title="`${preset.fontFamily}, ${preset.fontSize}px`"
            @click="applyTextPreset(preset)"
          >
            <span
              :class="preset.className"
              :style="{ fontFamily: preset.fontFamily }"
              class="text-[13px] leading-tight text-prop-value select-none"
            >{{ preset.label }}</span>
          </button>
        </div>
        <p v-else :class="HINT_CLASS">No text styles match your search.</p>
      </PanelSection>
    </div>
  </div>
</template>

<script lang="ts" setup>
import { computed, ref, onMounted } from 'vue'
import { MoveDown, MoveRight } from 'lucide-vue-next'

import { Switch } from '@/components/ui/switch'
import {
  HINT_CLASS, PANEL_BAR_CLASS, PanelSection, PropRow, PropSearch,
  SEGMENTED_CLASS, SEGMENT_CLASS, SMALL_SWITCH_CLASS, TILE_CLASS,
} from '@/components/PropertyPanel'
import useHandleCreate from '@/hooks/useHandleCreate'
import { useMainStore } from '@/store/modules/main'

interface TextPreset {
  id: string
  label: string
  className: string
  fontSize: number
  fontWeight: string
  fontFamily: string
  textTransform?: string
  letterSpacing?: string
}

const textPresets: TextPreset[] = [
  {
    id: 'bold-title',
    label: 'Bold',
    className: 'font-black',
    fontSize: 72,
    fontWeight: '900',
    fontFamily: 'Bebas Neue',
    letterSpacing: '0'
  },
  {
    id: 'elegant',
    label: 'Elegant',
    className: 'font-light',
    fontSize: 48,
    fontWeight: '300',
    fontFamily: 'Playfair Display',
    letterSpacing: '1'
  },
  {
    id: 'modern',
    label: 'Modern',
    className: 'font-semibold tracking-wide',
    fontSize: 40,
    fontWeight: '600',
    fontFamily: 'Inter',
    letterSpacing: '4'
  },
  {
    id: 'classic',
    label: 'Classic',
    className: 'font-medium',
    fontSize: 44,
    fontWeight: '500',
    fontFamily: 'Garamond',
    letterSpacing: '0'
  },
  {
    id: 'display',
    label: 'Display',
    className: 'font-extrabold',
    fontSize: 80,
    fontWeight: '800',
    fontFamily: 'Oswald',
    letterSpacing: '0'
  },
  {
    id: 'minimal',
    label: 'Minimal',
    className: 'font-normal uppercase tracking-widest',
    fontSize: 28,
    fontWeight: '400',
    fontFamily: 'Montserrat',
    textTransform: 'uppercase',
    letterSpacing: '8'
  },
  {
    id: 'headline',
    label: 'Headline',
    className: 'font-bold',
    fontSize: 64,
    fontWeight: '700',
    fontFamily: 'Merriweather',
    letterSpacing: '-1'
  },
  {
    id: 'subheading',
    label: 'Subhead',
    className: 'font-semibold',
    fontSize: 36,
    fontWeight: '600',
    fontFamily: 'Lato',
    letterSpacing: '1'
  },
  {
    id: 'impact',
    label: 'Impact',
    className: 'font-black uppercase tracking-tight',
    fontSize: 88,
    fontWeight: '900',
    fontFamily: 'Impact',
    textTransform: 'uppercase',
    letterSpacing: '-2'
  },
  {
    id: 'refined',
    label: 'Refined',
    className: 'font-normal',
    fontSize: 40,
    fontWeight: '400',
    fontFamily: 'Raleway',
    letterSpacing: '2'
  },
  {
    id: 'emphasis',
    label: 'Emphasis',
    className: 'font-bold italic',
    fontSize: 42,
    fontWeight: '700',
    fontFamily: 'Georgia',
    letterSpacing: '0'
  },
  {
    id: 'compact',
    label: 'Compact',
    className: 'font-semibold uppercase',
    fontSize: 24,
    fontWeight: '600',
    fontFamily: 'Ubuntu',
    textTransform: 'uppercase',
    letterSpacing: '6'
  },
  {
    id: 'statement',
    label: 'Statement',
    className: 'font-black tracking-tight',
    fontSize: 96,
    fontWeight: '900',
    fontFamily: 'Poppins',
    letterSpacing: '-3'
  },
  {
    id: 'casual',
    label: 'Casual',
    className: 'font-medium',
    fontSize: 38,
    fontWeight: '500',
    fontFamily: 'Comic Sans MS',
    letterSpacing: '1'
  },
  {
    id: 'fancy',
    label: 'Fancy',
    className: 'font-light tracking-wide',
    fontSize: 52,
    fontWeight: '300',
    fontFamily: 'Dancing Script',
    letterSpacing: '5'
  },
  {
    id: 'punchy',
    label: 'Punchy',
    className: 'font-extrabold uppercase',
    fontSize: 56,
    fontWeight: '800',
    fontFamily: 'Abril Fatface',
    textTransform: 'uppercase',
    letterSpacing: '1'
  },
]

const { createTextElement, createTextWithStyle } = useHandleCreate()
const mainStore = useMainStore()

const searchTerm = ref('')
const textStyle = ref<'transverse' | 'direction'>('transverse')
const textHollow = ref(false)

/** A quick-add button: the sample text in its own size, on a grey box */
const ADD_TEXT_CLASS = [
  'flex w-full min-w-0 items-center rounded-[5px] bg-prop-box px-3 py-2 text-left text-prop-value transition-colors',
  'hover:bg-prop-box-hover',
  'focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-inset focus-visible:ring-prop-border-strong',
].join(' ')

const DIRECTIONS = [
  { value: 'transverse' as const, label: 'Horizontal', icon: MoveRight },
  { value: 'direction' as const, label: 'Vertical', icon: MoveDown },
]

/** The styles whose name or font match the search */
const filteredPresets = computed(() => {
  const term = searchTerm.value.trim().toLowerCase()
  if (!term) return textPresets
  return textPresets.filter((preset) => `${preset.label} ${preset.fontFamily}`.toLowerCase().includes(term))
})

const drawText = async (fontSize: number) => {
  await createTextElement(fontSize, textStyle.value, textHollow.value)
}

const applyTextPreset = async (preset: TextPreset) => {
  // createTextWithStyle waits briefly for the font (preloaded on mount) and
  // re-measures the text if it arrives later, so the click is never blocked
  await createTextWithStyle({
    fontSize: preset.fontSize,
    fontWeight: preset.fontWeight,
    fontFamily: preset.fontFamily,
    textTransform: preset.textTransform,
    charSpacing: preset.letterSpacing ? parseInt(preset.letterSpacing) : 0,
    textStyle: textStyle.value,
    hollow: textHollow.value
  })
}

// Pre-load all fonts when component mounts
onMounted(async () => {
  const uniqueFonts = [...new Set(textPresets.map(p => p.fontFamily))]
  for (const font of uniqueFonts) {
    mainStore.ensureFontLoaded(font)
  }
})
</script>
