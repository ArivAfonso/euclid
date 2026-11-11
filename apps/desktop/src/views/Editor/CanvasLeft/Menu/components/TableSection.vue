<template>
  <div class="flex h-full flex-col">
    <!-- Back to the components, and where you are -->
    <div :class="cn(PANEL_BAR_CLASS, 'gap-1.5 pl-2')">
      <button
        type="button"
        :class="ICON_BUTTON_CLASS"
        title="Back to components"
        aria-label="Back to components"
        @click="backToComponents"
      >
        <ArrowLeft />
      </button>
      <h3 class="text-[11px] font-semibold text-prop-title select-none">Table</h3>
    </div>

    <div class="min-h-0 flex-1 overflow-y-auto">
      <!-- Grid picker -->
      <PanelSection title="Insert table">
        <template #actions>
          <span class="px-1 font-mono text-[11px] tabular-nums text-prop-label select-none">{{ hoverRows }} × {{ hoverCols }}</span>
        </template>
        <div
          class="mx-auto grid w-fit gap-[3px]"
          :style="{ gridTemplateColumns: `repeat(${GRID_COLS}, 1fr)` }"
          @mouseleave="resetHover"
        >
          <button
            v-for="index in GRID_ROWS * GRID_COLS"
            :key="index"
            type="button"
            class="h-[22px] w-[22px] rounded-[3px] transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-inset focus-visible:ring-prop-border-strong"
            :class="isHighlighted(index - 1) ? 'bg-prop-accent/30' : 'bg-prop-box hover:bg-prop-box-hover'"
            :aria-label="`Insert ${cellRow(index - 1) + 1} by ${cellCol(index - 1) + 1} table`"
            @mouseenter="setHover(index - 1)"
            @focus="setHover(index - 1)"
            @click="insertTable(cellRow(index - 1) + 1, cellCol(index - 1) + 1)"
          ></button>
        </div>
        <p class="text-center" :class="HINT_CLASS">Hover to choose a size, click to insert</p>
      </PanelSection>

      <!-- Custom size -->
      <PanelSection title="Custom size">
        <PropRow>
          <PropField label="Rows">
            <PropNumber
              :icon="Rows3"
              title="Rows"
              :min="1"
              :max="MAX_ROWS"
              :precision="0"
              :model-value="customRows"
              @update:model-value="(value) => (customRows = value)"
            />
          </PropField>
          <PropField label="Columns">
            <PropNumber
              :icon="Columns3"
              title="Columns"
              :min="1"
              :max="MAX_COLS"
              :precision="0"
              :model-value="customCols"
              @update:model-value="(value) => (customCols = value)"
            />
          </PropField>
        </PropRow>
        <button type="button" :class="TEXT_BUTTON_CLASS" class="w-full" @click="insertCustom">
          <Plus />
          <span>Add {{ clampedRows }} × {{ clampedCols }} table</span>
        </button>
      </PanelSection>

      <!-- Style presets -->
      <PanelSection title="Style">
        <template #actions>
          <span class="px-1 text-[11px] text-prop-label select-none">{{ selectedPreset.name }}</span>
        </template>
        <div class="grid grid-cols-4 gap-1.5">
          <button
            v-for="preset in TablePresets"
            :key="preset.id"
            type="button"
            :class="TILE_CLASS"
            class="p-1.5"
            :title="preset.name"
            :aria-pressed="preset.id === selectedPresetId"
            :data-active="preset.id === selectedPresetId || undefined"
            @click="selectedPresetId = preset.id"
          >
            <TablePresetPreview :preset="preset" class="w-full" />
            <span class="text-[10px]">{{ preset.name }}</span>
          </button>
        </div>
        <p :class="HINT_CLASS">Used for new tables. Restyle an existing table from the right panel.</p>
      </PanelSection>

      <!-- Templates -->
      <PanelSection title="Quick start">
        <div class="-mx-2 space-y-px">
          <button
            v-for="template in templates"
            :key="template.name"
            type="button"
            :class="LIST_ROW_CLASS"
            @click="insertTemplate(template)"
          >
            <component :is="template.icon" />
            <span class="min-w-0 flex-1 truncate">{{ template.name }}</span>
            <span class="font-mono text-[10px] tabular-nums text-prop-label">{{ template.data.length }} × {{ template.data[0].length }}</span>
          </button>
        </div>
      </PanelSection>

      <!-- Tips -->
      <PanelSection title="Editing tips" collapsible>
        <ul class="space-y-1.5">
          <li
            v-for="tip in tips"
            :key="tip.keys"
            class="flex items-center justify-between gap-2 text-[11px] text-prop-label select-none"
          >
            <span class="min-w-0">{{ tip.label }}</span>
            <kbd :class="KBD_CLASS">{{ tip.keys }}</kbd>
          </li>
        </ul>
      </PanelSection>
    </div>
  </div>
</template>

<script lang="ts" setup>
import { computed, ref } from 'vue'
import {
  HINT_CLASS, ICON_BUTTON_CLASS, KBD_CLASS, LIST_ROW_CLASS, PANEL_BAR_CLASS, PanelSection,
  PropField, PropNumber, PropRow, TEXT_BUTTON_CLASS, TILE_CLASS,
} from '@/components/PropertyPanel'
import { cn } from '@/lib/utils'
import { ArrowLeft, Rows3, Columns3, Plus, CalendarDays, Scale, Wallet } from 'lucide-vue-next'
import { TablePresets, getTablePreset, DefaultTablePreset } from '@/configs/table'
import useHandleCreate from '@/hooks/useHandleCreate'
import { useMainStore } from '@/store'
import TablePresetPreview from './TableComponents/TablePresetPreview.vue'

const mainStore = useMainStore()
const backToComponents = () => mainStore.setPoolType('editor')

const GRID_ROWS = 8
const GRID_COLS = 10
const MAX_ROWS = 100
const MAX_COLS = 30

const { createTableElement } = useHandleCreate()

const hoverIndex = ref<number | null>(null)
const customRows = ref<number>(4)
const customCols = ref<number>(4)
const selectedPresetId = ref<string>(DefaultTablePreset.id)

const selectedPreset = computed(() => getTablePreset(selectedPresetId.value))

const cellRow = (index: number) => Math.floor(index / GRID_COLS)
const cellCol = (index: number) => index % GRID_COLS

const hoverRows = computed(() => (hoverIndex.value === null ? 3 : cellRow(hoverIndex.value) + 1))
const hoverCols = computed(() => (hoverIndex.value === null ? 3 : cellCol(hoverIndex.value) + 1))

const isHighlighted = (index: number) =>
  hoverIndex.value !== null && cellRow(index) < hoverRows.value && cellCol(index) < hoverCols.value

const setHover = (index: number) => {
  hoverIndex.value = index
}
const resetHover = () => {
  hoverIndex.value = null
}

const clamp = (value: number, max: number) => Math.min(max, Math.max(1, Math.round(Number(value) || 1)))
const clampedRows = computed(() => clamp(customRows.value, MAX_ROWS))
const clampedCols = computed(() => clamp(customCols.value, MAX_COLS))

const insertTable = (rows: number, cols: number, data?: string[][]) =>
  createTableElement(rows, cols, selectedPresetId.value, data)

const insertCustom = () => insertTable(clampedRows.value, clampedCols.value)

interface TableTemplate {
  name: string
  icon: any
  data: string[][]
}

const templates: TableTemplate[] = [
  {
    name: 'Weekly Schedule',
    icon: CalendarDays,
    data: [
      ['Time', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri'],
      ['09:00', '', '', '', '', ''],
      ['11:00', '', '', '', '', ''],
      ['13:00', '', '', '', '', ''],
      ['15:00', '', '', '', '', ''],
    ],
  },
  {
    name: 'Comparison',
    icon: Scale,
    data: [
      ['Feature', 'Basic', 'Pro'],
      ['Users', '1', 'Unlimited'],
      ['Storage', '5 GB', '1 TB'],
      ['Support', 'Email', '24/7'],
    ],
  },
  {
    name: 'Budget',
    icon: Wallet,
    data: [
      ['Item', 'Qty', 'Price', 'Total'],
      ['', '', '', ''],
      ['', '', '', ''],
      ['', '', '', ''],
      ['Total', '', '', ''],
    ],
  },
]

const insertTemplate = (template: TableTemplate) =>
  insertTable(template.data.length, template.data[0].length, template.data)

const tips = [
  { label: 'Select a cell (table selected)', keys: 'Click' },
  { label: 'Edit a cell', keys: 'Dbl-click' },
  { label: 'Extend selection', keys: 'Shift+Click' },
  { label: 'Next cell', keys: 'Tab' },
  { label: 'Merge / unmerge', keys: 'Ctrl+M' },
  { label: 'Paste from a spreadsheet', keys: 'Ctrl+V' },
  { label: 'Resize rows / columns', keys: 'Drag borders' },
  { label: 'Add / remove rows & cols', keys: '+ / −' },
]
</script>
