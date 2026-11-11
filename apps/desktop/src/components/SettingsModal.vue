<template>
  <Dialog v-model:open="isOpen">
    <DialogContent class="flex h-[min(680px,calc(100vh-88px))] w-[calc(100vw-64px)] max-w-[980px] flex-col gap-0 overflow-hidden p-0 select-none">
      <DialogHeader class="mx-0 mt-0 shrink-0">
        <DialogTitle>
          Settings
        </DialogTitle>
        <DialogDescription>
          Configure application preferences and defaults.
        </DialogDescription>
      </DialogHeader>

      <div class="flex min-h-0 flex-1">
        <!-- Sections -->
        <nav
          role="tablist"
          aria-orientation="vertical"
          aria-label="Settings sections"
          class="w-48 shrink-0 space-y-0.5 overflow-y-auto border-r border-prop-divider p-2"
          @keydown="onTabKeydown"
        >
          <button
            v-for="section in sections"
            :id="`settings-tab-${section.id}`"
            :key="section.id"
            type="button"
            role="tab"
            :aria-selected="activeSection === section.id"
            :aria-controls="`settings-panel-${section.id}`"
            :tabindex="activeSection === section.id ? 0 : -1"
            class="flex h-7 w-full items-center gap-2 rounded-[5px] px-2 text-left text-[11px] transition-colors"
            :class="activeSection === section.id
              ? 'bg-prop-active font-medium text-prop-value'
              : 'text-prop-label hover:bg-prop-hover hover:text-prop-value'"
            @click="selectSection(section.id)"
          >
            <component :is="section.icon" class="h-3.5 w-3.5 shrink-0 stroke-[1.5] text-prop-icon" />
            {{ section.label }}
          </button>
        </nav>

        <!-- Current section -->
        <div
          :id="`settings-panel-${activeSection}`"
          ref="contentEl"
          role="tabpanel"
          :aria-labelledby="`settings-tab-${activeSection}`"
          class="min-w-0 flex-1 overflow-y-auto"
        >
          <div class="mx-auto max-w-[720px] px-6 py-4">
            <div class="pb-4">
              <h3 class="text-[12px] font-semibold text-prop-title">{{ currentSection.label }}</h3>
              <p class="mt-0.5 text-[11px] text-prop-label">{{ currentSection.description }}</p>
            </div>

            <div class="divide-y divide-prop-divider border-t border-prop-divider">
              <!-- General -->
              <template v-if="activeSection === 'general'">
                <SettingRow title="Theme" description="Choose how Euclid looks. Applies straight away.">
                  <div role="radiogroup" aria-label="Theme" class="grid max-w-sm grid-cols-2 gap-3">
                    <button
                      v-for="theme in themeOptions"
                      :key="theme.label"
                      type="button"
                      role="radio"
                      :aria-checked="isDarkMode === theme.dark"
                      class="rounded-[8px] border p-1.5 text-left transition-colors"
                      :class="isDarkMode === theme.dark
                        ? 'border-transparent shadow-[0_0_0_2px_hsl(var(--prop-value))]'
                        : 'border-prop-border hover:border-prop-border-strong'"
                      @click="handleToggleDarkMode(theme.dark)"
                    >
                      <div
                        class="flex h-16 gap-1.5 overflow-hidden rounded-md border p-1.5"
                        :class="theme.dark ? 'border-white/10 bg-[hsl(0,0%,9%)]' : 'border-black/10 bg-white'"
                      >
                        <div class="w-1/4 rounded-sm" :class="theme.dark ? 'bg-white/10' : 'bg-black/[0.06]'" />
                        <div class="flex flex-1 flex-col gap-1">
                          <div class="h-2 w-3/4 rounded-sm" :class="theme.dark ? 'bg-white/25' : 'bg-black/15'" />
                          <div class="h-2 w-1/2 rounded-sm" :class="theme.dark ? 'bg-white/10' : 'bg-black/[0.07]'" />
                          <div class="mt-auto h-4 w-2/3 rounded-sm" :class="theme.dark ? 'bg-white/[0.06]' : 'bg-black/[0.04]'" />
                        </div>
                      </div>
                      <div class="flex items-center gap-1.5 px-1 pb-0.5 pt-2 text-[11px] font-medium text-prop-value">
                        <component :is="theme.icon" class="h-3.5 w-3.5" />
                        {{ theme.label }}
                      </div>
                    </button>
                  </div>
                </SettingRow>

                <SettingRow title="Language" description="Language of the application interface.">
                  <div class="w-48">
                    <Select v-model="language">
                      <SelectTrigger class="h-7 text-[11px]">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectGroup>
                          <SelectItem value="en" class="text-[11px]">English</SelectItem>
                          <SelectItem value="zh" class="text-[11px]">中文</SelectItem>
                          <SelectItem value="ja" class="text-[11px]">日本語</SelectItem>
                        </SelectGroup>
                      </SelectContent>
                    </Select>
                  </div>
                </SettingRow>

                <SettingRow title="File management" description="How your work is kept between sessions.">
                  <SettingToggle
                    label="Auto save"
                    description="Automatically save changes periodically"
                    :checked="autoSaveEnabled"
                    @update:checked="handleToggleAutoSave"
                  />
                </SettingRow>
              </template>

              <!-- Canvas -->
              <template v-else-if="activeSection === 'canvas'">
                <SettingRow title="Grid" description="Lines drawn across the canvas, aligned with the ruler units.">
                  <SettingToggle
                    label="Show grid"
                    description="Display grid lines on the canvas"
                    :checked="showGrid"
                    @update:checked="handleToggleGrid"
                  />
                  <div class="space-y-2 pl-14">
                    <p class="text-[11px] text-prop-label">Grid lines per ruler division</p>
                    <SegmentedControl
                      label="Grid density"
                      :options="densityOptions"
                      :model-value="String(gridDensity)"
                      @update:model-value="handleGridDensityChange"
                    />
                  </div>
                </SettingRow>

                <SettingRow title="Rulers" description="Measurements along the top and left edges of the canvas.">
                  <SettingToggle
                    label="Show rulers"
                    description="Display rulers along the edges"
                    :checked="showRulers"
                    @update:checked="handleToggleRulers"
                  />
                  <SettingToggle
                    label="Selection overlay"
                    description="Show selection values on the rulers and shade the artboard instead"
                    :checked="showRulerSelection"
                    @update:checked="handleToggleRulerSelection"
                  />
                </SettingRow>

                <SettingRow title="Measurement unit" description="Used by the rulers, the size badge and position fields.">
                  <RadioGroup :model-value="String(unitMode)" class="gap-3" @update:model-value="setUnitMode">
                    <label v-for="unit in unitOptions" :key="unit.id" class="flex cursor-pointer items-start gap-3">
                      <RadioGroupItem :value="String(unit.id)" class="mt-0.5" />
                      <div class="space-y-0.5">
                        <div class="text-[11px] font-medium leading-4 text-prop-value">
                          {{ unit.label }}
                          <span class="ml-1 font-mono text-[11px] font-normal text-prop-label">{{ unit.short }}</span>
                        </div>
                        <p class="text-[11px] text-prop-label">{{ unit.description }}</p>
                      </div>
                    </label>
                  </RadioGroup>
                </SettingRow>
              </template>

              <!-- Guides & Snapping -->
              <template v-else-if="activeSection === 'guides'">
                <SettingRow title="Ruler guides" description="Lines you drag out of the rulers to line things up.">
                  <SettingToggle
                    label="Show guides"
                    description="Display ruler guides on the canvas"
                    :checked="showGuides"
                    @update:checked="handleToggleGuides"
                  />
                </SettingRow>

                <SettingRow title="Snapping" description="What elements snap to while you move them.">
                  <SettingToggle
                    label="Snap to grid"
                    description="Snap elements to grid lines"
                    :checked="snapToGrid"
                    @update:checked="handleToggleSnap"
                  />
                  <SettingToggle
                    label="Snap to guides"
                    description="Snap element edges and centers to ruler guides"
                    :checked="snapToGuides"
                    @update:checked="handleToggleSnapToGuides"
                  />
                </SettingRow>
              </template>

              <!-- Overlays -->
              <template v-else-if="activeSection === 'overlays'">
                <SettingRow title="Selection" description="Helpers shown around the selected element.">
                  <SettingToggle
                    label="Bubble menu"
                    description="Floating quick actions above the selected element, tailored to each kind of element"
                    :checked="showBubbleMenu"
                    @update:checked="handleToggleBubbleMenu"
                  />
                  <SettingToggle
                    label="Show dimensions"
                    description="Display the selected object's size label"
                    :checked="showDimensionLabel"
                    @update:checked="handleToggleDimensionLabel"
                  />
                </SettingRow>

                <SettingRow title="Canvas controls" description="Floating bleed line, pan and safe line buttons over the canvas.">
                  <SettingToggle
                    label="Show canvas controls"
                    description="Right-click the toolbar to add them there instead"
                    :checked="showCanvasControls"
                    @update:checked="handleToggleCanvasControls"
                  />
                </SettingRow>
              </template>

              <!-- Editor -->
              <template v-else-if="activeSection === 'editor'">
                <SettingRow title="Input" description="Shortcuts and hotkeys while editing.">
                  <SettingToggle
                    label="Keyboard shortcuts"
                    description="Enable keyboard shortcuts and hotkeys"
                    :checked="!disableHotkeys"
                    @update:checked="handleToggleHotkeys"
                  />
                </SettingRow>

                <SettingRow title="Left sidebar" description="Default panel shown in the left sidebar.">
                  <RadioGroup v-model="defaultSidebarPanel" class="gap-3">
                    <label v-for="panel in sidebarOptions" :key="panel.value" class="flex cursor-pointer items-start gap-3">
                      <RadioGroupItem :value="panel.value" class="mt-0.5" />
                      <div class="space-y-0.5">
                        <div class="text-[11px] font-medium leading-4 text-prop-value">{{ panel.label }}</div>
                        <p class="text-[11px] text-prop-label">{{ panel.description }}</p>
                      </div>
                    </label>
                  </RadioGroup>
                </SettingRow>
              </template>

              <!-- Export -->
              <template v-else-if="activeSection === 'export'">
                <SettingRow title="Default format" description="Choose the default format when exporting projects.">
                  <div role="radiogroup" aria-label="Default export format" class="grid max-w-md grid-cols-4 gap-2">
                    <button
                      v-for="fmt in exportFormats"
                      :key="fmt.value"
                      type="button"
                      role="radio"
                      :aria-checked="exportType === fmt.value"
                      class="flex flex-col items-center gap-1.5 rounded-[8px] border px-2 py-3 transition-colors"
                      :class="exportType === fmt.value
                        ? 'border-transparent bg-prop-active text-prop-value shadow-[0_0_0_2px_hsl(var(--prop-value))]'
                        : 'border-prop-border text-prop-label hover:border-prop-border-strong hover:text-prop-value'"
                      @click="handleExportTypeChange(fmt.value)"
                    >
                      <component :is="fmt.icon" class="h-5 w-5" />
                      <span class="text-[11px] font-medium">{{ fmt.label }}</span>
                    </button>
                  </div>
                </SettingRow>

                <SettingRow title="Export quality" description="Higher quality gives sharper images and larger files.">
                  <div class="max-w-sm space-y-2">
                    <div class="flex items-center justify-between">
                      <span class="text-[11px] font-medium text-prop-value">Quality</span>
                      <span class="rounded-[5px] bg-prop-box px-1.5 py-0.5 font-mono text-[11px] text-prop-value">{{ exportQuality }}%</span>
                    </div>
                    <Slider
                      :model-value="[exportQuality]"
                      @update:model-value="(val) => { if (Array.isArray(val) && val.length) exportQuality = val[0] }"
                      :min="10"
                      :max="100"
                      :step="5"
                    />
                    <div class="flex justify-between text-[11px] text-prop-label">
                      <span>Draft</span>
                      <span>Maximum</span>
                    </div>
                  </div>
                </SettingRow>

                <SettingRow title="PowerPoint export" description="Options for exporting to .pptx.">
                  <SettingToggle
                    label="Rasterize uncommon fonts"
                    description="Render custom fonts as images to guarantee correct appearance in PowerPoint. Disable to keep editable text (may use a fallback font)."
                    :checked="pptRasterizeFonts"
                    @update:checked="pptRasterizeFonts = $event"
                  />
                </SettingRow>
              </template>
            </div>
          </div>
        </div>
      </div>

      <div class="flex shrink-0 items-center justify-between border-t border-prop-divider px-4 py-3">
        <Button
          variant="ghost"
          class="h-7 rounded-[5px] px-2 text-[11px] text-prop-label hover:bg-prop-hover hover:text-prop-value"
          @click="resetToDefaults"
        >
          Reset to Defaults
        </Button>
        <div class="flex items-center gap-2">
          <Button
            variant="outline"
            class="h-7 rounded-[5px] border-prop-border bg-transparent px-3 text-[11px] hover:bg-prop-hover"
            @click="isOpen = false"
          >
            Cancel
          </Button>
          <Button
            class="h-7 rounded-[5px] px-3 text-[11px] border-transparent bg-red-600 text-white hover:bg-red-700 hover:text-white"
            @click="saveAndClose"
          >
            Save
          </Button>
        </div>
      </div>
    </DialogContent>
  </Dialog>
</template>

<script setup lang="ts">
import { computed, defineComponent, h, nextTick, ref, watch, type Component, type PropType } from 'vue'
import { storeToRefs } from 'pinia'
import { useMainStore } from '@/store'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { Switch } from '@/components/ui/switch'
import { SEGMENTED_CLASS, SEGMENT_CLASS, SMALL_SWITCH_CLASS } from '@/components/PropertyPanel'
import { Slider } from '@/components/ui/slider'
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group'
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import {
  Image,
  FileJson,
  FileType,
  FileDown,
  Frame,
  Keyboard,
  Magnet,
  Moon,
  PanelsTopLeft,
  Share2,
  SlidersHorizontal,
  Sun,
} from 'lucide-vue-next'
import type { ExportTypes } from '@/types/common'
import { DesignUnitMode } from '@/configs/background'
import { DefaultUnitMode } from '@/utils/image'
import useCanvas from '@/views/Canvas/useCanvas'
import useGuides from '@/hooks/useGuides'
import useCanvasControls from '@/hooks/useCanvasControls'
import useBubbleMenu from '@/hooks/useBubbleMenu'

const props = defineProps<{
  open?: boolean
}>()

const emit = defineEmits<{
  'update:open': [value: boolean]
}>()

// ─── Building blocks ───

/** A setting: title and description on the left, its controls on the right */
const SettingRow = defineComponent({
  props: {
    title: { type: String, required: true },
    description: String,
  },
  setup(rowProps, { slots }) {
    return () => h('div', { class: 'grid grid-cols-1 gap-3 py-4 sm:grid-cols-[minmax(0,15rem)_minmax(0,1fr)] sm:gap-8' }, [
      h('div', { class: 'space-y-1' }, [
        h('h4', { class: 'text-[11px] font-medium text-prop-value' }, rowProps.title),
        rowProps.description ? h('p', { class: 'text-[11px] leading-4 text-prop-label' }, rowProps.description) : null,
      ]),
      h('div', { class: 'min-w-0 space-y-4' }, slots.default?.()),
    ])
  },
})

let toggleCount = 0

/** A switch with its label and an optional description */
const SettingToggle = defineComponent({
  props: {
    label: { type: String, required: true },
    description: String,
    checked: Boolean,
  },
  emits: ['update:checked'],
  setup(toggleProps, { emit: emitToggle }) {
    const id = `setting-toggle-${++toggleCount}`
    return () => h('div', { class: 'flex items-start gap-3' }, [
      h(Switch, {
        id,
        checked: toggleProps.checked,
        class: ['mt-px', SMALL_SWITCH_CLASS],
        'onUpdate:checked': (value: boolean) => emitToggle('update:checked', value),
      }),
      h('div', { class: 'min-w-0 space-y-0.5' }, [
        h('label', { for: id, class: 'block cursor-pointer text-[11px] font-medium leading-4 text-prop-value' }, toggleProps.label),
        toggleProps.description ? h('p', { class: 'text-[11px] leading-4 text-prop-label' }, toggleProps.description) : null,
      ]),
    ])
  },
})

/** A row of mutually exclusive options */
const SegmentedControl = defineComponent({
  props: {
    options: { type: Array as PropType<{ value: string; label: string }[]>, required: true },
    modelValue: { type: String, required: true },
    label: String,
  },
  emits: ['update:modelValue'],
  setup(controlProps, { emit: emitControl }) {
    return () => h('div', {
      role: 'radiogroup',
      'aria-label': controlProps.label,
      class: [SEGMENTED_CLASS, 'inline-flex'],
    }, controlProps.options.map((option) => {
      const active = option.value === controlProps.modelValue
      return h('button', {
        type: 'button',
        role: 'radio',
        'aria-checked': active,
        class: [SEGMENT_CLASS, 'flex-none px-3'],
        'data-active': active || undefined,
        onClick: () => emitControl('update:modelValue', option.value),
      }, option.label)
    }))
  },
})

// ─── Sections ───

type SectionId = 'general' | 'canvas' | 'guides' | 'overlays' | 'editor' | 'export'

const sections: { id: SectionId; label: string; description: string; icon: Component }[] = [
  { id: 'general', label: 'General', description: 'Appearance, language and how your work is saved.', icon: SlidersHorizontal },
  { id: 'canvas', label: 'Canvas', description: 'The grid, the rulers and the units used for measurements.', icon: Frame },
  { id: 'guides', label: 'Guides & Snapping', description: 'Ruler guides and what elements snap to while you move them.', icon: Magnet },
  { id: 'overlays', label: 'Overlays', description: 'Floating helpers drawn over the canvas.', icon: PanelsTopLeft },
  { id: 'editor', label: 'Editor', description: 'Keyboard input and the panels the editor opens with.', icon: Keyboard },
  { id: 'export', label: 'Export', description: 'Defaults used when you export a project.', icon: Share2 },
]

const activeSection = ref<SectionId>('general')
const currentSection = computed(() => sections.find((section) => section.id === activeSection.value) ?? sections[0])
const contentEl = ref<HTMLElement>()

const selectSection = (id: SectionId) => {
  activeSection.value = id
  nextTick(() => contentEl.value?.scrollTo({ top: 0 }))
}

/** Arrow keys, Home and End move between sections, like any vertical tab list */
const onTabKeydown = (e: KeyboardEvent) => {
  const index = sections.findIndex((section) => section.id === activeSection.value)
  const last = sections.length - 1
  const next = { ArrowDown: index + 1, ArrowUp: index - 1, Home: 0, End: last }[e.key]
  if (next === undefined) return
  e.preventDefault()
  const section = sections[(next + sections.length) % sections.length]
  selectSection(section.id)
  nextTick(() => document.getElementById(`settings-tab-${section.id}`)?.focus())
}

const themeOptions = [
  { dark: false, label: 'Light', icon: Sun },
  { dark: true, label: 'Dark', icon: Moon },
]

const UNIT_DETAILS: Record<string, { label: string; short: string; description: string }> = {
  mm: { label: 'Millimeters', short: 'mm', description: 'Physical sizes, for print work' },
  px: { label: 'Pixels', short: 'px', description: 'Screen sizes, for digital designs' },
  inch: { label: 'Inches', short: 'in', description: 'Physical sizes in imperial units' },
}
const unitOptions = DesignUnitMode.map((unit) => ({
  id: unit.id,
  ...(UNIT_DETAILS[unit.name] ?? { label: unit.name, short: unit.name, description: '' }),
}))

const sidebarOptions = [
  { value: 'editor', label: 'Editor', description: 'Tools for adding text, images, shapes and more' },
  { value: 'layers', label: 'Layers', description: 'The list of elements on the page' },
]

// ─── Settings state ───

const isOpen = ref(props.open ?? false)
const mainStore = useMainStore()
const { isDarkMode, disableHotkeys, unitMode, exportType } = storeToRefs(mainStore)

// Local state for settings
const autoSaveEnabled = ref(localStorage.getItem('autoSave') === 'true')
const showGrid = ref(localStorage.getItem('showGrid') !== 'false')
const gridDensity = ref(Number(localStorage.getItem('gridDensity')) || 2)
const gridDensityOptions = [
  { value: 1, label: 'Sparse' },
  { value: 2, label: 'Normal' },
  { value: 5, label: 'Dense' },
  { value: 10, label: 'Very dense' },
]
const densityOptions = gridDensityOptions.map((item) => ({ value: String(item.value), label: item.label }))
const showRulers = ref(localStorage.getItem('showRulers') !== 'false')
const showRulerSelection = ref(localStorage.getItem('rulerSelectionHighlight') === 'true')
// Guide and snap settings are shared with the title bar, guides panel and hotkeys
const { showGuides, snapToGrid, snapToGuides, setShowGuides, setLockGuides } = useGuides()
const showDimensionLabel = ref(localStorage.getItem('showDimensionLabel') !== 'false')
// Persisted by the hook, which the editor reads to mount or unmount the floating controls
const { showCanvasControls } = useCanvasControls()
// Persisted by the hook, which the editor reads to mount or unmount the bubble menu
const { showBubbleMenu } = useBubbleMenu()
const language = ref(localStorage.getItem('language') || 'en')
const defaultSidebarPanel = ref(localStorage.getItem('defaultSidebarPanel') || 'editor')
const exportQuality = ref(Number(localStorage.getItem('exportQuality') || 90))
const pptRasterizeFonts = ref(localStorage.getItem('pptRasterizeFonts') !== 'false')

const exportFormats = [
  { value: 'image' as ExportTypes, label: 'Image', icon: Image },
  { value: 'pdf' as ExportTypes, label: 'PDF', icon: FileDown },
  { value: 'svg' as ExportTypes, label: 'SVG', icon: FileType },
  { value: 'json' as ExportTypes, label: 'JSON', icon: FileJson },
]

watch(isOpen, (value) => {
  emit('update:open', value)
})

watch(() => props.open, (value) => {
  if (value !== undefined) {
    isOpen.value = value
    if (value) {
      // Reload persisted state when opening
      autoSaveEnabled.value = localStorage.getItem('autoSave') === 'true'
      showGrid.value = localStorage.getItem('showGrid') !== 'false'
      gridDensity.value = Number(localStorage.getItem('gridDensity')) || 2
      showRulers.value = localStorage.getItem('showRulers') !== 'false'
      showRulerSelection.value = localStorage.getItem('rulerSelectionHighlight') === 'true'
      showDimensionLabel.value = localStorage.getItem('showDimensionLabel') !== 'false'
      language.value = localStorage.getItem('language') || 'en'
      defaultSidebarPanel.value = localStorage.getItem('defaultSidebarPanel') || 'editor'
      exportQuality.value = Number(localStorage.getItem('exportQuality') || 90)
      pptRasterizeFonts.value = localStorage.getItem('pptRasterizeFonts') !== 'false'
    }
  }
})

const handleToggleDarkMode = (value: boolean) => {
  if (value) {
    mainStore.setDarkMode(true)
  } else {
    mainStore.setDarkMode(false)
  }
}

const handleToggleAutoSave = (value: boolean) => {
  autoSaveEnabled.value = value
  localStorage.setItem('autoSave', String(value))
}

const handleToggleGrid = (value: boolean) => {
  showGrid.value = value
  localStorage.setItem('showGrid', String(value))
  const [canvas] = useCanvas()
  if (canvas?.rulerInstance) {
    canvas.rulerInstance.showGrid = value
    canvas.requestRenderAll()
  }
}

const handleGridDensityChange = (value: unknown) => {
  const density = Number(value) || 2
  gridDensity.value = density
  localStorage.setItem('gridDensity', String(density))
  const [canvas] = useCanvas()
  if (canvas?.rulerInstance) {
    canvas.rulerInstance.gridDensity = density
    canvas.requestRenderAll()
  }
}

const handleToggleRulers =(value: boolean) => {
  showRulers.value = value
  localStorage.setItem('showRulers', String(value))
}

const handleToggleRulerSelection = (value: boolean) => {
  showRulerSelection.value = value
  localStorage.setItem('rulerSelectionHighlight', String(value))
  const [canvas] = useCanvas()
  if (canvas?.rulerInstance) {
    canvas.rulerInstance.highlightSelection = value
    canvas.requestRenderAll()
  }
}

const setUnitMode = (value: unknown) => {
  const unit = Number(value)
  if ([0, 1, 2].includes(unit)) unitMode.value = unit
}

const handleToggleGuides = (value: boolean) => setShowGuides(value)

const handleToggleDimensionLabel = (value: boolean) => {
  showDimensionLabel.value = value
  localStorage.setItem('showDimensionLabel', String(value))
  window.dispatchEvent(new Event('dimension-label-setting-changed'))
}

const handleToggleCanvasControls = (value: boolean) => {
  showCanvasControls.value = value
}

const handleToggleBubbleMenu = (value: boolean) => {
  showBubbleMenu.value = value
}

const handleToggleSnap = (value: boolean) => {
  snapToGrid.value = value
}

const handleToggleSnapToGuides = (value: boolean) => {
  snapToGuides.value = value
}

const handleToggleHotkeys = (value: boolean) => {
  mainStore.disableHotkeys = !value
}

const handleExportTypeChange = (type: ExportTypes) => {
  mainStore.setExportType(type)
}

const resetToDefaults = () => {
  autoSaveEnabled.value = false
  handleToggleGrid(true)
  handleGridDensityChange(2)
  showRulers.value = true
  handleToggleRulerSelection(false)
  setShowGuides(true)
  setLockGuides(false)
  showDimensionLabel.value = true
  showCanvasControls.value = true
  showBubbleMenu.value = true
  snapToGrid.value = false
  snapToGuides.value = true
  language.value = 'en'
  defaultSidebarPanel.value = 'editor'
  exportQuality.value = 90
  pptRasterizeFonts.value = true
  unitMode.value = DefaultUnitMode
  handleToggleDarkMode(false)
  mainStore.disableHotkeys = false
  mainStore.setExportType('image')
}

const saveAndClose = () => {
  localStorage.setItem('autoSave', String(autoSaveEnabled.value))
  localStorage.setItem('showGrid', String(showGrid.value))
  localStorage.setItem('showRulers', String(showRulers.value))
  localStorage.setItem('rulerSelectionHighlight', String(showRulerSelection.value))
  localStorage.setItem('showDimensionLabel', String(showDimensionLabel.value))
  localStorage.setItem('language', language.value)
  localStorage.setItem('defaultSidebarPanel', defaultSidebarPanel.value)
  localStorage.setItem('exportQuality', String(exportQuality.value))
  localStorage.setItem('pptRasterizeFonts', String(pptRasterizeFonts.value))
  localStorage.setItem('unitMode', String(unitMode.value))
  isOpen.value = false
}
</script>

<style scoped>
:deep(.radix-dialog-overlay) {
  background-color: transparent !important;
}
</style>
