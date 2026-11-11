<template>
  <!--
    The image's color filters and adjustments, for the "Edit image" popover
    (like the adjustments in Figma's image fill panel). `section` picks the
    tab: preset filters, or adjustment sliders that grow out from zero.
  -->
  <div v-if="props.section === 'filters'" :class="POPOVER_SECTION_CLASS">
    <div class="grid grid-cols-3 gap-1.5">
      <button
        v-for="preset in colorPresets"
        :key="preset.id"
        type="button"
        :aria-pressed="activePreset === preset.id"
        :class="[
          'relative h-14 overflow-hidden rounded-[5px] transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-prop-border-strong',
          activePreset === preset.id
            ? 'ring-2 ring-prop-value/70'
            : 'ring-1 ring-inset ring-black/10 hover:opacity-90 dark:ring-white/10'
        ]"
        @click="applyColorPreset(preset.id)"
      >
        <img :src="preset.preview" alt="" class="absolute inset-0 h-full w-full object-cover" loading="lazy" draggable="false" />
        <div class="absolute inset-0 bg-gradient-to-t from-black/70 via-black/10 to-transparent"></div>
        <div class="absolute inset-x-0 bottom-0 p-1">
          <span class="text-[10px] font-medium text-white drop-shadow-sm">{{ preset.name }}</span>
        </div>
      </button>
    </div>
    <button
      v-if="activePreset && activePreset !== 'none'"
      type="button"
      :class="TEXT_BUTTON_CLASS"
      class="w-full"
      @click="clearColorPreset"
    >
      <X /><span>Clear filter</span>
    </button>
  </div>

  <!--
    Adjust: the rows stack like the sidebar's (label and value on top, the
    slider and its ruler across the full width below), in three blocks:
    one-click looks, light and color, then texture.
  -->
  <template v-else>
    <div :class="POPOVER_SECTION_CLASS">
      <PropRow label="Grayscale" :icon="Eclipse">
        <div :class="SEGMENTED_CLASS" class="flex-1" role="group" aria-label="Grayscale">
          <button
            v-for="mode in GRAYSCALE_MODES"
            :key="mode.value"
            type="button"
            :class="SEGMENT_CLASS"
            :title="`${mode.label} grayscale (click again to turn off)`"
            :aria-pressed="grayscale === mode.value"
            :data-active="grayscale === mode.value || undefined"
            @click="changeGrayscaleMode(mode.value)"
          >{{ mode.label }}</button>
        </div>
      </PropRow>
      <!-- Separate tiles, not a segmented control: any of them can be on at once -->
      <PropRow label="Effects" :icon="WandSparkles">
        <div class="grid min-w-0 flex-1 grid-cols-3 gap-1">
          <button
            v-for="effect in EFFECTS"
            :key="effect"
            type="button"
            :class="TILE_CLASS"
            class="h-6"
            :aria-pressed="effects.includes(effect)"
            :data-active="effects.includes(effect) || undefined"
            @click="toggleEffect(effect)"
          ><span>{{ effect }}</span></button>
        </div>
      </PropRow>
    </div>

    <div v-for="(group, index) in ADJUSTMENT_GROUPS" :key="index" :class="cn(POPOVER_SECTION_CLASS, 'space-y-3')">
      <PropRow v-for="item in group" :key="item.type" :label="item.label">
        <PropSlider
          :model-value="values[item.type]"
          :min="item.min"
          :max="item.max"
          :step="item.step"
          :multiplier="item.multiplier"
          :suffix="item.suffix"
          :tick-step="item.tickStep"
          :aria-label="item.label"
          @update:model-value="(value) => (values[item.type] = value)"
          @commit="(value) => applyAdjustment(item, value)"
        />
      </PropRow>
    </div>

    <div v-if="hasAdjustments" :class="POPOVER_SECTION_CLASS">
      <button type="button" :class="TEXT_BUTTON_CLASS" class="w-full" @click="resetAdjustments">
        <RotateCcw /><span>Reset adjustments</span>
      </button>
    </div>
  </template>
</template>

<script lang="ts" setup>
import { computed, reactive, ref, watch } from 'vue'
import { storeToRefs } from 'pinia'
import { useMainStore } from '@/store'
import { filters, Image } from 'fabric'
import { SharpenMatrix, EmbossMatrix, GrayscaleType } from '@/configs/images'
import useCanvas from '@/views/Canvas/useCanvas'
import { cn } from '@/lib/utils'
import {
  PropRow, PropSlider, TEXT_BUTTON_CLASS, SEGMENTED_CLASS, SEGMENT_CLASS, POPOVER_SECTION_CLASS, TILE_CLASS,
  providePropInline,
} from '@/components/PropertyPanel'
import { Eclipse, RotateCcw, WandSparkles, X } from 'lucide-vue-next'

type GrayscaleMode = 'average' | 'luminosity' | 'lightness'
const GRAYSCALE_MODES: { value: GrayscaleMode; label: string }[] = [
  { value: 'average', label: 'Average' },
  { value: 'luminosity', label: 'Luma' },
  { value: 'lightness', label: 'Bright' },
]

type EffectName = 'Invert' | 'Sharpen' | 'Emboss'
const EFFECTS: EffectName[] = ['Invert', 'Sharpen', 'Emboss']

type AdjustmentType = 'Brightness' | 'Contrast' | 'Saturation' | 'Vibrance' | 'HueRotation' | 'Noise' | 'Pixelate' | 'Blur'

/** One slider: the fabric filter it drives, and how its value reads (the filter's own range, shown scaled) */
interface Adjustment {
  label: string
  type: AdjustmentType
  /** The filter option that holds the value */
  option: string
  min: number
  max: number
  step: number
  /** Shown scale: 100 reads the filter's -1–1 as -100–100 */
  multiplier?: number
  suffix?: string
  tickStep?: number
  create: (value: number) => unknown
}

const ADJUSTMENT_GROUPS: Adjustment[][] = [
  [
    { label: 'Brightness', type: 'Brightness', option: 'brightness', min: -1, max: 1, step: 0.01, multiplier: 100, create: (value) => new filters.Brightness({ brightness: value }) },
    { label: 'Contrast', type: 'Contrast', option: 'contrast', min: -1, max: 1, step: 0.01, multiplier: 100, create: (value) => new filters.Contrast({ contrast: value }) },
    { label: 'Saturation', type: 'Saturation', option: 'saturation', min: -1, max: 1, step: 0.01, multiplier: 100, create: (value) => new filters.Saturation({ saturation: value }) },
    { label: 'Vibrance', type: 'Vibrance', option: 'vibrance', min: -1, max: 1, step: 0.01, multiplier: 100, create: (value) => new filters.Vibrance({ vibrance: value }) },
    // fabric turns the hue by rotation × 180°, so -1–1 already covers every hue
    { label: 'Hue', type: 'HueRotation', option: 'rotation', min: -1, max: 1, step: 1 / 180, multiplier: 180, suffix: '°', tickStep: 90, create: (value) => new filters.HueRotation({ rotation: value }) },
  ],
  [
    { label: 'Noise', type: 'Noise', option: 'noise', min: 0, max: 1000, step: 10, multiplier: 0.1, create: (value) => new filters.Noise({ noise: value }) },
    { label: 'Pixelate', type: 'Pixelate', option: 'blocksize', min: 0, max: 20, step: 1, suffix: 'px', create: (value) => new filters.Pixelate({ blocksize: value }) },
    { label: 'Blur', type: 'Blur', option: 'blur', min: 0, max: 1, step: 0.01, multiplier: 100, create: (value) => new filters.Blur({ blur: value }) },
  ],
]
const ADJUSTMENTS = ADJUSTMENT_GROUPS.flat()

// The Adjust rows stack like the sidebar's, so each slider gets the panel's full width
providePropInline(false)

const props = withDefaults(defineProps<{
  section?: 'filters' | 'adjust'
}>(), {
  section: 'filters',
})

const [canvas] = useCanvas()
const { canvasObject } = storeToRefs(useMainStore())

const handleElement = computed(() => canvasObject.value as Image)

// ==================== COLOR PRESETS (FILTERS) ====================
interface ColorPreset {
  id: string
  name: string
  filters: string[]
  preview: string
}

const colorPresets: ColorPreset[] = [
  { 
    id: 'none', 
    name: 'Original', 
    filters: [],
    preview: './img/previews/filters/nature.jpg'
  },
  { 
    id: 'vintage', 
    name: 'Vintage', 
    filters: ['Vintage'],
    preview: './img/previews/filters/vintage.png'
  },
  { 
    id: 'sepia', 
    name: 'Sepia', 
    filters: ['Sepia'],
    preview: './img/previews/filters/sepia.png'
  },
  { 
    id: 'cool', 
    name: 'Cool', 
    filters: ['Kodachrome'],
    preview: './img/previews/filters/cool.png'
  },
  { 
    id: 'warm', 
    name: 'Warm', 
    filters: ['Brownie'],
    preview: './img/previews/filters/warm.png'
  },
  { 
    id: 'vivid', 
    name: 'Vivid', 
    filters: ['Technicolor'],
    preview: './img/previews/filters/vivid.png'
  },
  { 
    id: 'polaroid', 
    name: 'Polaroid', 
    filters: ['Polaroid'],
    preview: './img/previews/filters/polaroid.png'
  },
  { 
    id: 'noir', 
    name: 'Noir', 
    filters: ['BlackWhite'],
    preview: './img/previews/filters/noir.png'
  },
  { 
    id: 'mellow', 
    name: 'Mellow', 
    filters: ['Vintage', 'Polaroid'],
    preview: './img/previews/filters/mellow.png'
  },
]

const activePreset = ref<string>('none')
const presetFilterTypes = ['Vintage', 'Sepia', 'Kodachrome', 'Brownie', 'Technicolor', 'Polaroid', 'BlackWhite']

const applyColorPreset = (presetId: string) => {
  if (!handleElement.value) return
  
  const preset = colorPresets.find(p => p.id === presetId)
  if (!preset) return
  
  activePreset.value = presetId
  
  // Remove existing preset filters
  handleElement.value.filters = handleElement.value.filters.filter(
    f => !presetFilterTypes.includes(f.type)
  )

  if (preset.filters.length === 0) {
    handleElement.value.applyFilters()
    canvas.renderAll()
    return
  }
  
  // Apply new preset filters
  preset.filters.forEach(filterName => {
    if (filterName === 'Vintage') {
      // @ts-ignore
      handleElement.value.filters.push(new filters.Vintage())
    } else if (filterName === 'Sepia') {
      // @ts-ignore
      handleElement.value.filters.push(new filters.Sepia())
    } else if (filterName === 'Kodachrome') {
      // @ts-ignore
      handleElement.value.filters.push(new filters.Kodachrome())
    } else if (filterName === 'Brownie') {
      // @ts-ignore
      handleElement.value.filters.push(new filters.Brownie())
    } else if (filterName === 'Technicolor') {
      // @ts-ignore
      handleElement.value.filters.push(new filters.Technicolor())
    } else if (filterName === 'Polaroid') {
      // @ts-ignore
      handleElement.value.filters.push(new filters.Polaroid())
    } else if (filterName === 'BlackWhite') {
      // @ts-ignore
      handleElement.value.filters.push(new filters.BlackWhite())
    }
  })
  
  handleElement.value.applyFilters()
  canvas.renderAll()
}

const clearColorPreset = () => {
  if (!handleElement.value) return
  
  activePreset.value = 'none'
  
  handleElement.value.filters = handleElement.value.filters.filter(
    f => !presetFilterTypes.includes(f.type)
  )
  
  handleElement.value.applyFilters()
  canvas.renderAll()
}

// ==================== ADJUSTMENTS ====================
type AnyFilter = { type: string } & Record<string, unknown>

const imageFilters = (): AnyFilter[] => (handleElement.value?.filters ?? []) as unknown as AnyFilter[]

const sameMatrix = (filter: AnyFilter, matrix: number[]) => {
  const own = filter.matrix as number[] | undefined
  return filter.type === 'Convolute' && !!own && own.length === matrix.length && own.every((v, i) => v === matrix[i])
}

/** Which of the one-click effects a filter is, if any */
const effectOf = (filter: AnyFilter): EffectName | undefined =>
  filter.type === 'Invert' ? 'Invert'
    : sameMatrix(filter, SharpenMatrix) ? 'Sharpen'
    : sameMatrix(filter, EmbossMatrix) ? 'Emboss'
    : undefined

const createEffect = (name: EffectName) =>
  name === 'Invert' ? new filters.Invert() : new filters.Convolute({ matrix: name === 'Sharpen' ? SharpenMatrix : EmbossMatrix })

const grayscale = ref<GrayscaleMode | ''>('')
const effects = ref<EffectName[]>([])
const values = reactive(Object.fromEntries(ADJUSTMENTS.map((item) => [item.type, 0])) as Record<AdjustmentType, number>)

/** A value that changes nothing, so its filter is left off (a 0px pixelate would also hang the 2D filter backend) */
const isOff = (item: Adjustment, value: number) => (item.type === 'Pixelate' ? value <= 1 : Math.abs(value) < 1e-9)

/** Hue turns wrap around: bring any stored rotation back into -1–1 */
const wrapHue = (rotation: number) => ((((rotation + 1) % 2) + 2) % 2) - 1

/** Read the selected image's filters back into the controls */
const syncFromImage = () => {
  const list = imageFilters()
  const mode = list.find((filter) => filter.type === GrayscaleType)?.mode
  grayscale.value = GRAYSCALE_MODES.some((item) => item.value === mode) ? (mode as GrayscaleMode) : ''
  effects.value = EFFECTS.filter((name) => list.some((filter) => effectOf(filter) === name))
  for (const item of ADJUSTMENTS) {
    const value = Number(list.find((filter) => filter.type === item.type)?.[item.option])
    values[item.type] = !Number.isFinite(value) ? 0 : item.type === 'HueRotation' ? wrapHue(value) : value
  }
}
watch(handleElement, syncFromImage, { immediate: true })

/** Swap the filters `owns` picks out for `next`, leaving every other filter (presets ...) alone */
const replaceFilters = (owns: (filter: AnyFilter) => boolean, next: unknown[]) => {
  const image = handleElement.value
  if (!image) return
  image.filters = [...imageFilters().filter((filter) => !owns(filter)), ...next] as unknown as Image['filters']
  image.applyFilters()
  canvas.renderAll()
}

// Clicking the chosen mode again turns grayscale off
const changeGrayscaleMode = (mode: GrayscaleMode) => {
  grayscale.value = grayscale.value === mode ? '' : mode
  replaceFilters(
    (filter) => filter.type === GrayscaleType,
    grayscale.value ? [new filters.Grayscale({ mode: grayscale.value })] : [],
  )
}

const toggleEffect = (name: EffectName) => {
  effects.value = effects.value.includes(name) ? effects.value.filter((item) => item !== name) : [...effects.value, name]
  replaceFilters((filter) => !!effectOf(filter), EFFECTS.filter((item) => effects.value.includes(item)).map(createEffect))
}

const applyAdjustment = (item: Adjustment, value: number) => {
  values[item.type] = value
  replaceFilters((filter) => filter.type === item.type, isOff(item, value) ? [] : [item.create(value)])
}

const hasAdjustments = computed(() =>
  !!grayscale.value || effects.value.length > 0 || ADJUSTMENTS.some((item) => !isOff(item, values[item.type])),
)

/** Everything on this tab back to the original (a preset from the Filters tab stays) */
const resetAdjustments = () => {
  grayscale.value = ''
  effects.value = []
  for (const item of ADJUSTMENTS) values[item.type] = 0
  const types = new Set<string>([GrayscaleType, ...ADJUSTMENTS.map((item) => item.type)])
  replaceFilters((filter) => types.has(filter.type) || !!effectOf(filter), [])
}
</script>

