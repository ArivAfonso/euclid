<template>
  <div class="flex h-full flex-col bg-white dark:bg-[hsl(0,0%,9%)]">
    <div class="flex-1 overflow-y-auto px-3 py-3">
      <div class="space-y-2.5">
        <Button variant="outline" size="sm" class="w-full h-7 text-[11px] justify-start" @click="backToComponents">
          <ArrowLeft class="h-3 w-3 mr-1" />Components
        </Button>

        <!-- Grid picker -->
        <div class="space-y-2 border border-border/50 rounded-md p-2.5 bg-muted/20">
          <div class="flex items-center justify-between mb-1">
            <h3 class="text-xs font-bold text-foreground flex items-center gap-1.5 uppercase tracking-wide select-none">
              <div class="w-1.5 h-1.5 bg-red-600 rounded-sm"></div>
              Insert Table
            </h3>
            <Badge variant="outline" class="text-[10px] px-1.5 py-0 select-none font-mono">
              {{ hoverRows }} × {{ hoverCols }}
            </Badge>
          </div>

          <div
            class="grid gap-[3px] w-fit mx-auto"
            :style="{ gridTemplateColumns: `repeat(${GRID_COLS}, 1fr)` }"
            @mouseleave="resetHover"
          >
            <button
              v-for="index in GRID_ROWS * GRID_COLS"
              :key="index"
              type="button"
              class="w-[22px] h-[22px] rounded-[3px] border transition-colors cursor-pointer"
              :class="isHighlighted(index - 1)
                ? 'bg-primary/20 border-primary'
                : 'bg-background border-border hover:border-primary/50'"
              :aria-label="`Insert ${cellRow(index - 1) + 1} by ${cellCol(index - 1) + 1} table`"
              @mouseenter="setHover(index - 1)"
              @click="insertTable(cellRow(index - 1) + 1, cellCol(index - 1) + 1)"
            ></button>
          </div>
          <p class="text-[10px] text-muted-foreground text-center select-none">
            Hover to choose a size, click to insert
          </p>
        </div>

        <Separator />

        <!-- Custom size -->
        <div class="space-y-2 border border-border/50 rounded-md p-2.5 bg-muted/20">
          <div class="flex items-center justify-between mb-1">
            <h3 class="text-xs font-bold text-foreground flex items-center gap-1.5 uppercase tracking-wide select-none">
              <div class="w-1.5 h-1.5 bg-red-600 rounded-sm"></div>
              Custom Size
            </h3>
          </div>
          <div class="grid grid-cols-2 gap-2">
            <div class="space-y-1">
              <Label class="text-[10px] text-muted-foreground flex items-center gap-1">
                <Rows3 class="h-2.5 w-2.5" />Rows
              </Label>
              <Input v-model.number="customRows" type="number" min="1" :max="MAX_ROWS" class="h-8 text-xs" @keydown.stop />
            </div>
            <div class="space-y-1">
              <Label class="text-[10px] text-muted-foreground flex items-center gap-1">
                <Columns3 class="h-2.5 w-2.5" />Columns
              </Label>
              <Input v-model.number="customCols" type="number" min="1" :max="MAX_COLS" class="h-8 text-xs" @keydown.stop />
            </div>
          </div>
          <Button size="sm" class="w-full h-8 text-xs" @click="insertCustom">
            <Plus class="h-3.5 w-3.5 mr-1" />
            Add {{ clampedRows }} × {{ clampedCols }} table
          </Button>
        </div>

        <Separator />

        <!-- Style presets -->
        <div class="space-y-2 border border-border/50 rounded-md p-2.5 bg-muted/20">
          <div class="flex items-center justify-between mb-1">
            <h3 class="text-xs font-bold text-foreground flex items-center gap-1.5 uppercase tracking-wide select-none">
              <div class="w-1.5 h-1.5 bg-red-600 rounded-sm"></div>
              Style
            </h3>
            <Badge variant="secondary" class="text-[10px] px-1.5 py-0 select-none">{{ selectedPreset.name }}</Badge>
          </div>
          <div class="grid grid-cols-4 gap-1.5">
            <button
              v-for="preset in TablePresets"
              :key="preset.id"
              type="button"
              class="flex flex-col items-center gap-1 rounded-md border p-1 transition-colors cursor-pointer"
              :class="preset.id === selectedPresetId ? 'border-primary ring-1 ring-primary/40' : 'border-border hover:border-primary/50'"
              :title="preset.name"
              @click="selectedPresetId = preset.id"
            >
              <TablePresetPreview :preset="preset" class="w-full" />
              <span class="text-[9px] font-medium text-muted-foreground truncate w-full text-center">{{ preset.name }}</span>
            </button>
          </div>
          <p class="text-[10px] text-muted-foreground select-none">Used for new tables. Restyle an existing table from the right panel.</p>
        </div>

        <Separator />

        <!-- Templates -->
        <div class="space-y-2 border border-border/50 rounded-md p-2.5 bg-muted/20">
          <div class="flex items-center justify-between mb-1">
            <h3 class="text-xs font-bold text-foreground flex items-center gap-1.5 uppercase tracking-wide select-none">
              <div class="w-1.5 h-1.5 bg-red-600 rounded-sm"></div>
              Quick Start
            </h3>
          </div>
          <div class="space-y-1.5">
            <Button
              v-for="template in templates"
              :key="template.name"
              variant="outline"
              class="h-auto w-full justify-between px-3 py-2 hover:bg-primary/10"
              @click="insertTemplate(template)"
            >
              <span class="flex items-center gap-2 text-xs font-medium text-foreground">
                <component :is="template.icon" class="h-3.5 w-3.5 text-muted-foreground" />
                {{ template.name }}
              </span>
              <span class="text-[10px] font-mono text-muted-foreground">
                {{ template.data.length }} × {{ template.data[0].length }}
              </span>
            </Button>
          </div>
        </div>

        <Separator />

        <!-- Tips -->
        <div class="space-y-2 border border-border/50 rounded-md p-2.5 bg-muted/20">
          <div class="flex items-center justify-between mb-1">
            <h3 class="text-xs font-bold text-foreground flex items-center gap-1.5 uppercase tracking-wide select-none">
              <div class="w-1.5 h-1.5 bg-red-600 rounded-sm"></div>
              Editing Tips
            </h3>
          </div>
          <ul class="space-y-1 text-[11px] text-muted-foreground select-none">
            <li v-for="tip in tips" :key="tip.keys" class="flex items-start justify-between gap-2">
              <span>{{ tip.label }}</span>
              <kbd class="shrink-0 rounded border border-border bg-background px-1 font-mono text-[10px] text-foreground">{{ tip.keys }}</kbd>
            </li>
          </ul>
        </div>
      </div>
    </div>
  </div>
</template>

<script lang="ts" setup>
import { computed, ref } from 'vue'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Separator } from '@/components/ui/separator'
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
