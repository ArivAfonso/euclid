<template>
  <div v-if="table" class="space-y-3 select-none">
    <!-- v-show, not v-if: rebuilding these on every reselect was most of the selection lag -->
    <div v-show="isTableActive">
      <ElementPosition />
    </div>

    <!-- Selection -->
    <div class="space-y-2 border border-border/50 rounded-md p-2.5 bg-muted/20">
      <div class="flex items-center justify-between mb-1">
        <h3 class="text-xs font-bold text-foreground flex items-center gap-1.5 uppercase tracking-wide">
          <div class="w-1.5 h-1.5 bg-red-600 rounded-sm"></div>
          Selection
        </h3>
        <Badge variant="outline" class="text-[10px] px-1.5 py-0 font-mono">{{ selectionLabel }}</Badge>
      </div>
      <div class="grid grid-cols-4 gap-1.5">
        <IconButton label="Select all cells" @click="selectAll"><Grid3x3 class="h-3.5 w-3.5" /></IconButton>
        <IconButton label="Select row" :disabled="!hasSelection" @click="selectRow"><Rows3 class="h-3.5 w-3.5" /></IconButton>
        <IconButton label="Select column" :disabled="!hasSelection" @click="selectColumn"><Columns3 class="h-3.5 w-3.5" /></IconButton>
        <IconButton label="Edit cell text" @click="editCell"><Pencil class="h-3.5 w-3.5" /></IconButton>
      </div>
      <div class="grid grid-cols-2 gap-1.5">
        <Button variant="outline" size="sm" class="h-7 text-[11px]" :disabled="!hasSelection" @click="clearSelection">
          <SquareDashed class="h-3 w-3 mr-1" />Deselect
        </Button>
        <Button variant="outline" size="sm" class="h-7 text-[11px]" @click="clearContent">
          <Eraser class="h-3 w-3 mr-1" />Clear text
        </Button>
      </div>
      <p class="text-[10px] text-muted-foreground">
        {{ hasSelection ? 'Style changes apply to the selected cells.' : 'No cells selected — style changes apply to the whole table.' }}
      </p>
    </div>

    <!-- Structure -->
    <div class="space-y-2 border border-border/50 rounded-md p-2.5 bg-muted/20">
      <div class="flex items-center justify-between mb-1">
        <h3 class="text-xs font-bold text-foreground flex items-center gap-1.5 uppercase tracking-wide">
          <div class="w-1.5 h-1.5 bg-red-600 rounded-sm"></div>
          Structure
        </h3>
        <Badge variant="secondary" class="text-[10px] px-1.5 py-0 font-mono">{{ rows }} × {{ cols }}</Badge>
      </div>
      <div class="grid grid-cols-2 gap-2">
        <div class="space-y-1">
          <Label class="text-[10px] text-muted-foreground flex items-center gap-1"><Rows3 class="h-2.5 w-2.5" />Rows</Label>
          <Input :model-value="rows" type="number" min="1" max="200" class="h-8 text-xs" @change="(e: Event) => setGrid(numberFrom(e), cols)" @keydown.stop />
        </div>
        <div class="space-y-1">
          <Label class="text-[10px] text-muted-foreground flex items-center gap-1"><Columns3 class="h-2.5 w-2.5" />Columns</Label>
          <Input :model-value="cols" type="number" min="1" max="50" class="h-8 text-xs" @change="(e: Event) => setGrid(rows, numberFrom(e))" @keydown.stop />
        </div>
      </div>
      <div class="grid grid-cols-4 gap-1.5">
        <IconButton label="Insert row above" @click="insertRow('above')"><BetweenHorizontalStart class="h-3.5 w-3.5" /></IconButton>
        <IconButton label="Insert row below" @click="insertRow('below')"><BetweenHorizontalEnd class="h-3.5 w-3.5" /></IconButton>
        <IconButton label="Insert column left" @click="insertColumn('left')"><BetweenVerticalStart class="h-3.5 w-3.5" /></IconButton>
        <IconButton label="Insert column right" @click="insertColumn('right')"><BetweenVerticalEnd class="h-3.5 w-3.5" /></IconButton>
      </div>
      <div class="grid grid-cols-2 gap-1.5">
        <Button variant="outline" size="sm" class="h-7 text-[11px]" :disabled="!hasSelection || rows <= 1" @click="deleteRows">
          <Trash2 class="h-3 w-3 mr-1" />Delete row
        </Button>
        <Button variant="outline" size="sm" class="h-7 text-[11px]" :disabled="!hasSelection || cols <= 1" @click="deleteColumns">
          <Trash2 class="h-3 w-3 mr-1" />Delete column
        </Button>
        <Button variant="outline" size="sm" class="h-7 text-[11px]" :disabled="!canMerge" @click="mergeCells">
          <TableCellsMerge class="h-3 w-3 mr-1" />Merge
        </Button>
        <Button variant="outline" size="sm" class="h-7 text-[11px]" :disabled="!canUnmerge" @click="unmergeCells">
          <TableCellsSplit class="h-3 w-3 mr-1" />Unmerge
        </Button>
      </div>
    </div>

    <!-- Text -->
    <div v-if="style" class="space-y-3 border border-border/50 rounded-md p-2.5 bg-muted/20">
      <div class="flex items-center justify-between mb-1">
        <h3 class="text-xs font-bold text-foreground flex items-center gap-1.5 uppercase tracking-wide">
          <div class="w-1.5 h-1.5 bg-red-600 rounded-sm"></div>
          Text
        </h3>
      </div>

      <!-- Font -->
      <div class="grid grid-cols-2 gap-2">
        <div class="space-y-1.5">
          <Label class="text-[10px] text-muted-foreground flex items-center gap-1"><Type class="h-2.5 w-2.5" />Family</Label>
          <VirtualizedFontSelect
            :model-value="style.fontFamily"
            :font-groups="fontGroups"
            @update:model-value="(val: string) => val && setFontFamily(val)"
          />
        </div>
        <div class="space-y-1.5">
          <Label class="text-[10px] text-muted-foreground flex items-center gap-1"><Baseline class="h-2.5 w-2.5" />Size</Label>
          <NumberComboBox
            :model-value="round(style.fontSize)"
            :options="FONT_SIZES"
            @update:model-value="(val: string) => setNumberStyle('fontSize', val, 1)"
          />
        </div>
      </div>

      <!-- Color -->
      <ColorField label="Color" :icon="Palette" :model-value="style.textFill" @update:model-value="(c) => applyStyle({ textFill: c }, true)" />

      <!-- Style -->
      <div class="space-y-1.5">
        <Label class="text-[10px] text-muted-foreground flex items-center gap-1"><Paintbrush class="h-2.5 w-2.5" />Style</Label>
        <div class="grid grid-cols-4 gap-1">
          <IconButton label="Bold" :active="isBold" compact @click="applyStyle({ fontWeight: isBold ? 'normal' : 'bold' })"><Bold class="h-3.5 w-3.5" /></IconButton>
          <IconButton label="Italic" :active="style.fontStyle === 'italic'" compact @click="applyStyle({ fontStyle: style.fontStyle === 'italic' ? 'normal' : 'italic' })"><Italic class="h-3.5 w-3.5" /></IconButton>
          <IconButton label="Underline" :active="style.underline" compact @click="applyStyle({ underline: !style.underline })"><Underline class="h-3.5 w-3.5" /></IconButton>
          <IconButton label="Strikethrough" :active="style.linethrough" compact @click="applyStyle({ linethrough: !style.linethrough })"><Strikethrough class="h-3.5 w-3.5" /></IconButton>
        </div>
      </div>

      <!-- Horizontal alignment -->
      <div class="space-y-1.5">
        <Label class="text-[10px] text-muted-foreground flex items-center gap-1"><AlignLeft class="h-2.5 w-2.5" />Horizontal</Label>
        <div class="grid grid-cols-4 gap-1">
          <IconButton v-for="opt in H_ALIGN" :key="opt.value" :label="opt.label" :active="style.textAlign === opt.value" compact @click="applyStyle({ textAlign: opt.value })">
            <component :is="opt.icon" class="h-3.5 w-3.5" />
          </IconButton>
        </div>
      </div>

      <!-- Vertical alignment -->
      <div class="space-y-1.5">
        <Label class="text-[10px] text-muted-foreground flex items-center gap-1"><AlignVerticalJustifyCenter class="h-2.5 w-2.5" />Vertical</Label>
        <div class="grid grid-cols-3 gap-1">
          <IconButton v-for="opt in V_ALIGN" :key="opt.value" :label="opt.label" :active="style.verticalAlign === opt.value" compact @click="applyStyle({ verticalAlign: opt.value })">
            <component :is="opt.icon" class="h-3.5 w-3.5" />
          </IconButton>
        </div>
      </div>

      <!-- Spacing -->
      <div class="grid grid-cols-2 gap-2">
        <div class="space-y-1.5">
          <Label class="text-[10px] text-muted-foreground flex items-center gap-1"><MoveVertical class="h-2.5 w-2.5" />Line height</Label>
          <NumberComboBox
            :model-value="round(style.lineHeight, 2)"
            :options="LINE_HEIGHTS"
            @update:model-value="(val: string) => setNumberStyle('lineHeight', val, 0.5)"
          />
        </div>
        <div class="space-y-1.5">
          <Label class="text-[10px] text-muted-foreground flex items-center gap-1"><MoveHorizontal class="h-2.5 w-2.5" />Letter spacing</Label>
          <NumberComboBox
            :model-value="round(style.charSpacing)"
            :options="CHAR_SPACINGS"
            @update:model-value="(val: string) => setNumberStyle('charSpacing', val, -200)"
          />
        </div>
      </div>
    </div>

    <!-- Cell colors -->
    <div v-if="style" class="space-y-2 border border-border/50 rounded-md p-2.5 bg-muted/20">
      <div class="flex items-center justify-between mb-1">
        <h3 class="text-xs font-bold text-foreground flex items-center gap-1.5 uppercase tracking-wide">
          <div class="w-1.5 h-1.5 bg-red-600 rounded-sm"></div>
          Cell
        </h3>
        <Badge variant="outline" class="text-[10px] px-1.5 py-0 font-mono">{{ selectionLabel }}</Badge>
      </div>
      <div class="grid grid-cols-2 gap-2">
        <ColorField label="Fill" :icon="PaintBucket" :model-value="style.fill" @update:model-value="(c) => applyStyle({ fill: c }, true)" />
        <ColorField label="Border" :icon="Square" :model-value="style.stroke" @update:model-value="(c) => applyStyle({ stroke: c }, true)" />
      </div>
    </div>

    <!-- Table appearance -->
    <div class="space-y-2 border border-border/50 rounded-md p-2.5 bg-muted/20">
      <div class="flex items-center justify-between mb-1">
        <h3 class="text-xs font-bold text-foreground flex items-center gap-1.5 uppercase tracking-wide">
          <div class="w-1.5 h-1.5 bg-red-600 rounded-sm"></div>
          Table Style
        </h3>
      </div>
      <div class="grid grid-cols-4 gap-1.5">
        <button
          v-for="preset in TablePresets"
          :key="preset.id"
          type="button"
          class="flex flex-col items-center gap-1 rounded-md border border-border p-1 hover:border-primary/60 transition-colors cursor-pointer"
          :title="`Apply ${preset.name}`"
          @click="applyPreset(preset)"
        >
          <TablePresetPreview :preset="preset" class="w-full" />
          <span class="text-[9px] font-medium text-muted-foreground truncate w-full text-center">{{ preset.name }}</span>
        </button>
      </div>
      <div class="grid grid-cols-2 gap-2">
        <ColorField label="Background" :icon="PaintBucket" :model-value="tableProps.cellFill" @update:model-value="setTableFill" />
        <ColorField label="Borders" :icon="Square" :model-value="tableProps.cellStroke" @update:model-value="setTableStroke" />
      </div>
      <div class="grid grid-cols-3 gap-2">
        <div class="space-y-1">
          <Label class="text-[10px] text-muted-foreground">Border</Label>
          <Input :model-value="round(tableProps.cellStrokeWidth, 1)" type="number" min="0" max="40" step="0.5" class="h-8 text-xs" @change="(e: Event) => setBorderWidth(numberFrom(e))" @keydown.stop />
        </div>
        <div class="space-y-1">
          <Label class="text-[10px] text-muted-foreground">Padding</Label>
          <Input :model-value="round(tableProps.cellPadding)" type="number" min="0" max="200" class="h-8 text-xs" @change="(e: Event) => setPadding(numberFrom(e))" @keydown.stop />
        </div>
        <div class="space-y-1">
          <Label class="text-[10px] text-muted-foreground">Spacing</Label>
          <Input :model-value="round(tableProps.cellSpacing)" type="number" min="0" max="200" class="h-8 text-xs" @change="(e: Event) => setSpacing(numberFrom(e))" @keydown.stop />
        </div>
      </div>
      <Button variant="outline" size="sm" class="h-7 w-full text-[11px]" @click="resetColors">
        <RotateCcw class="h-3 w-3 mr-1" />Reset cell colors
      </Button>
    </div>

    <!-- Dimensions -->
    <div class="space-y-2 border border-border/50 rounded-md p-2.5 bg-muted/20">
      <div class="flex items-center justify-between mb-1">
        <h3 class="text-xs font-bold text-foreground flex items-center gap-1.5 uppercase tracking-wide">
          <div class="w-1.5 h-1.5 bg-red-600 rounded-sm"></div>
          Cell Size
        </h3>
      </div>
      <div class="grid grid-cols-3 gap-2">
        <div class="space-y-1">
          <Label class="text-[10px] text-muted-foreground flex items-center gap-1"><MoveHorizontal class="h-2.5 w-2.5" />Col width</Label>
          <Input :model-value="dimensions.colWidth" type="number" min="1" class="h-8 text-xs" @change="(e: Event) => setColumnWidth(numberFrom(e))" @keydown.stop />
        </div>
        <div class="space-y-1">
          <Label class="text-[10px] text-muted-foreground flex items-center gap-1"><MoveVertical class="h-2.5 w-2.5" />Row height</Label>
          <Input :model-value="dimensions.rowHeight" type="number" min="1" class="h-8 text-xs" @change="(e: Event) => setRowHeight(numberFrom(e))" @keydown.stop />
        </div>
        <div class="space-y-1">
          <Label class="text-[10px] text-muted-foreground">Min height</Label>
          <Input :model-value="dimensions.minHeight" type="number" min="1" class="h-8 text-xs" @change="(e: Event) => setMinHeight(numberFrom(e))" @keydown.stop />
        </div>
      </div>
      <p class="text-[10px] text-muted-foreground">
        {{ hasSelection ? 'Width/height apply to the selected columns/rows.' : 'Width/height apply to every column/row.' }}
      </p>
      <div class="grid grid-cols-3 gap-1.5">
        <Button variant="outline" size="sm" class="h-7 text-[10px] px-1" @click="distributeColumns">Even cols</Button>
        <Button variant="outline" size="sm" class="h-7 text-[10px] px-1" @click="distributeRows">Even rows</Button>
        <Button variant="outline" size="sm" class="h-7 text-[10px] px-1" @click="autoFitRows">Fit rows</Button>
      </div>
    </div>

    <!-- Behaviour -->
    <div class="space-y-2 border border-border/50 rounded-md p-2.5 bg-muted/20">
      <div class="flex items-center justify-between mb-1">
        <h3 class="text-xs font-bold text-foreground flex items-center gap-1.5 uppercase tracking-wide">
          <div class="w-1.5 h-1.5 bg-red-600 rounded-sm"></div>
          Behaviour
        </h3>
      </div>
      <div class="space-y-1.5">
        <Label class="text-[10px] text-muted-foreground">Side handles resize</Label>
        <ToggleGroup :model-value="tableProps.edgeResizeMode" type="single" variant="outline" class="grid grid-cols-2 gap-1.5" @update:model-value="setEdgeMode">
          <ToggleGroupItem value="single" class="h-7 text-[11px]">Outer cell</ToggleGroupItem>
          <ToggleGroupItem value="proportional" class="h-7 text-[11px]">All cells</ToggleGroupItem>
        </ToggleGroup>
      </div>
      <div class="space-y-1.5">
        <Label class="text-[10px] text-muted-foreground">New columns</Label>
        <ToggleGroup :model-value="tableProps.columnInsertMode" type="single" variant="outline" class="grid grid-cols-2 gap-1.5" @update:model-value="setInsertMode">
          <ToggleGroupItem value="redistribute" class="h-7 text-[11px]">Keep width</ToggleGroupItem>
          <ToggleGroupItem value="expand" class="h-7 text-[11px]">Grow table</ToggleGroupItem>
        </ToggleGroup>
      </div>
      <div class="flex items-center justify-between pt-1">
        <Label class="text-[11px] text-foreground">Show + / − handles</Label>
        <Switch :checked="tableProps.showIndicators" @update:checked="setIndicators" />
      </div>
    </div>

    <div v-show="isTableActive" class="space-y-3">
      <!-- Keyed by table: they read their initial values once, on creation. -->
      <ElementShadow :key="`shadow-${tableKey}`" :hasShadow="!!table.shadow" />
      <ElementOpacity :key="`opacity-${tableKey}`" />
    </div>
  </div>
</template>

<script lang="ts" setup>
import { computed, onBeforeUnmount, ref, shallowRef, toRaw, watch } from 'vue'
import { storeToRefs } from 'pinia'
import { debounce } from 'lodash-es'
import { cache } from 'fabric'
import { useMainStore } from '@/store'
import useCanvas from '@/views/Canvas/useCanvas'
import {
  Table,
  getTableFromObject,
  commitTableChange,
  startTableCellEditing,
  type TableCellStyle,
  type TableTextAlign,
  type TableVerticalAlign,
} from '@/extension/table'
import { TablePresets, applyTablePreset, cellLabel, type TablePreset } from '@/configs/table'
import ElementPosition from '../Components/ElementPosition.vue'
import ElementOpacity from '../Components/ElementOpacity.vue'
import ElementShadow from '../Components/ElementShadow.vue'
import ColorField from '../Components/ColorField.vue'
import IconButton from '../Components/IconButton.vue'
import TablePresetPreview from '@/views/Editor/CanvasLeft/Menu/components/TableComponents/TablePresetPreview.vue'
import VirtualizedFontSelect from '@/components/VirtualizedFontSelect.vue'
import NumberComboBox from '@/components/NumberComboBox.vue'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Switch } from '@/components/ui/switch'
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group'
import {
  AlignCenter, AlignJustify, AlignLeft, AlignRight,
  AlignVerticalJustifyCenter, AlignVerticalJustifyEnd, AlignVerticalJustifyStart,
  Baseline, BetweenHorizontalEnd, BetweenHorizontalStart, BetweenVerticalEnd, BetweenVerticalStart,
  Bold, Columns3, Eraser, Grid3x3, Italic, MoveHorizontal, MoveVertical, PaintBucket, Paintbrush, Palette, Pencil,
  RotateCcw, Rows3, Square, SquareDashed, Strikethrough, TableCellsMerge, TableCellsSplit, Trash2, Type, Underline,
} from 'lucide-vue-next'

const FONT_SIZES = [8, 10, 12, 14, 16, 18, 20, 24, 28, 32, 36, 40, 48, 56, 64, 72, 96]
const LINE_HEIGHTS = [0.8, 1, 1.16, 1.25, 1.5, 1.75, 2, 2.5, 3]
const CHAR_SPACINGS = [-100, -50, 0, 50, 100, 200, 300, 500]

const H_ALIGN: { value: TableTextAlign; label: string; icon: any }[] = [
  { value: 'left', label: 'Align left', icon: AlignLeft },
  { value: 'center', label: 'Align center', icon: AlignCenter },
  { value: 'right', label: 'Align right', icon: AlignRight },
  { value: 'justify', label: 'Justify', icon: AlignJustify },
]
const V_ALIGN: { value: TableVerticalAlign; label: string; icon: any }[] = [
  { value: 'top', label: 'Align top', icon: AlignVerticalJustifyStart },
  { value: 'middle', label: 'Align middle', icon: AlignVerticalJustifyCenter },
  { value: 'bottom', label: 'Align bottom', icon: AlignVerticalJustifyEnd },
]

const mainStore = useMainStore()
const { canvasObject, fontGroups } = storeToRefs(mainStore)
const [canvas] = useCanvas()

// The table is mutated outside Vue; `version` invalidates the computed views.
const version = ref(0)
const bump = () => {
  version.value++
}
const table = shallowRef<Table | null>(null)

const subscribe = (next: Table | null) => {
  if (next === table.value) return
  table.value?.off('table:changed' as any, bump)
  table.value?.off('table:selection' as any, bump)
  table.value = next
  next?.on('table:changed' as any, bump)
  next?.on('table:selection' as any, bump)
  bump()
}

// Keep the last table while something else (or nothing) is selected: this
// panel is kept alive, and clearing `table` would tear the whole panel down
// (root v-if) only to rebuild it — ~400ms of component setup — on reselect.
watch(canvasObject, (obj) => {
  const next = getTableFromObject(toRaw(obj))
  if (next) subscribe(next)
}, { immediate: true })
onBeforeUnmount(() => subscribe(null))

const isTableActive = computed(() => !!table.value && toRaw(canvasObject.value) === table.value)
const tableKey = computed(() => (table.value as any)?.id ?? '')

const round = (value: number, digits = 0) => {
  const f = 10 ** digits
  return Math.round((value ?? 0) * f) / f
}
const numberFrom = (e: Event) => Number((e.target as HTMLInputElement).value)

const rows = computed(() => (version.value, table.value?.rows ?? 0))
const cols = computed(() => (version.value, table.value?.cols ?? 0))
const hasSelection = computed(() => (version.value, !!table.value?.hasSelection))
const canMerge = computed(() => (version.value, !!table.value?.canMergeSelection()))
const canUnmerge = computed(() => (version.value, !!table.value?.canUnmergeSelection()))

const selectionLabel = computed(() => {
  version.value
  const range = table.value?.getSelectionRange()
  if (!range) return 'Whole table'
  const from = cellLabel(range.minRow, range.minCol)
  const to = cellLabel(range.maxRow, range.maxCol)
  return from === to ? from : `${from}:${to}`
})

/** Style shown in the panel: the first targeted cell's style. */
const style = computed<TableCellStyle | null>(() => {
  version.value
  const t = table.value
  const first = t?.getTargetCells()[0]
  return t && first ? t.getCellStyle(first.row, first.col) : null
})
const isBold = computed(() => {
  const weight = style.value?.fontWeight
  return weight === 'bold' || Number(weight) >= 600
})

const tableProps = computed(() => {
  version.value
  const t = table.value
  return {
    cellFill: t?.cellFill ?? '#ffffff',
    cellStroke: t?.cellStroke ?? '#000000',
    cellStrokeWidth: t?.cellStrokeWidth ?? 0,
    cellPadding: t?.cellPadding ?? 0,
    cellSpacing: t?.cellSpacing ?? 0,
    edgeResizeMode: t?.edgeResizeMode ?? 'single',
    columnInsertMode: t?.columnInsertMode ?? 'redistribute',
    showIndicators: !!(t?.showInsertIndicators && t?.showDeleteIndicators),
  }
})

/** Columns/rows targeted by size edits: the selection, or all. */
const targetSpan = (t: Table) => {
  const range = t.getSelectionRange()
  const span = (from: number, to: number) => Array.from({ length: to - from + 1 }, (_, i) => from + i)
  return {
    cols: range ? span(range.minCol, range.maxCol) : span(0, t.cols - 1),
    rows: range ? span(range.minRow, range.maxRow) : span(0, t.rows - 1),
  }
}

const dimensions = computed(() => {
  version.value
  const t = table.value
  if (!t) return { colWidth: 0, rowHeight: 0, minHeight: 0 }
  const { cols: c, rows: r } = targetSpan(t)
  return {
    colWidth: Math.round(t.getColumnWidth(c[0] ?? 0)),
    rowHeight: Math.round(t.getRowHeight(r[0] ?? 0)),
    minHeight: Math.round(t.minCellHeight),
  }
})

// ─── Commit helpers ───

const commit = () => {
  const t = table.value
  if (!t) return
  commitTableChange(t)
  bump()
}
// Color pickers fire continuously while dragging; record history once settled.
const commitSoon = debounce(commit, 300)

const withTable = (fn: (t: Table) => void, live = false) => {
  const t = table.value
  if (!t) return
  fn(t)
  if (live) {
    t.setCoords()
    canvas?.requestRenderAll()
    bump()
    commitSoon()
  } else {
    commit()
  }
}

// ─── Selection ───

const selectAll = () => withTable((t) => t.selectAllCells())
const clearSelection = () => withTable((t) => t.clearCellSelection())
const selectRow = () => withTable((t) => {
  const range = t.getSelectionRange()
  if (range) t.selectRange({ row: range.minRow, col: 0 }, { row: range.maxRow, col: t.cols - 1 })
})
const selectColumn = () => withTable((t) => {
  const range = t.getSelectionRange()
  if (range) t.selectRange({ row: 0, col: range.minCol }, { row: t.rows - 1, col: range.maxCol })
})
const editCell = () => {
  const t = table.value
  if (!t) return
  const target = t._selectedCells[0] ?? { row: 0, col: 0 }
  startTableCellEditing(t, target.row, target.col)
}
const clearContent = () => withTable((t) => {
  t.getTargetCells().forEach(({ row, col }) => t.setCellTextValue(row, col, ''))
  t.relayout()
})

// ─── Structure ───

const setGrid = (r: number, c: number) => {
  if (!Number.isFinite(r) || !Number.isFinite(c)) return
  withTable((t) => t.resizeGrid(Math.min(200, r), Math.min(50, c)))
}

const insertRow = (where: 'above' | 'below') => withTable((t) => {
  const range = t.getSelectionRange()
  const position = range ? (where === 'above' ? range.minRow : range.maxRow + 1) : where === 'above' ? 0 : t.rows
  t.addRow(position)
  t.selectCell(position, range?.minCol ?? 0)
})

const insertColumn = (where: 'left' | 'right') => withTable((t) => {
  const range = t.getSelectionRange()
  const position = range ? (where === 'left' ? range.minCol : range.maxCol + 1) : where === 'left' ? 0 : t.cols
  t.addColumn(position)
  t.selectCell(range?.minRow ?? 0, position)
})

const deleteRows = () => withTable((t) => {
  const range = t.getSelectionRange()
  if (!range) return
  for (let r = range.maxRow; r >= range.minRow && t.rows > 1; r--) t.removeRow(r)
  t.selectCell(Math.min(range.minRow, t.rows - 1), Math.min(range.minCol, t.cols - 1))
})

const deleteColumns = () => withTable((t) => {
  const range = t.getSelectionRange()
  if (!range) return
  for (let c = range.maxCol; c >= range.minCol && t.cols > 1; c--) t.removeColumn(c)
  t.selectCell(Math.min(range.minRow, t.rows - 1), Math.min(range.minCol, t.cols - 1))
})

const mergeCells = () => withTable((t) => t.mergeSelection())
const unmergeCells = () => withTable((t) => t.unmergeSelection())

// ─── Cell styling ───

const applyStyle = (patch: Partial<TableCellStyle>, live = false) =>
  withTable((t) => t.setCellStyle(t.getTargetCells(), patch), live)

const setNumberStyle = (key: 'fontSize' | 'lineHeight' | 'charSpacing', raw: string, min: number) => {
  const value = Number(String(raw).replace(/[^\d.-]/g, ''))
  if (!Number.isFinite(value) || String(raw).trim() === '') return
  applyStyle({ [key]: Math.max(min, value) } as Partial<TableCellStyle>, true)
}

const setFontFamily = async (fontFamily: string) => {
  const t = table.value
  if (!t) return
  const targets = t.getTargetCells()
  await mainStore.ensureFontLoaded(fontFamily)
  // Measurements taken before the font finished loading are stale.
  cache.clearFontCache(fontFamily)
  if (table.value !== t) return
  t.setCellStyle(targets, { fontFamily })
  commit()
}

// ─── Table styling ───

const applyPreset = (preset: TablePreset) => withTable((t) => applyTablePreset(t, preset))
const setTableFill = (color: string) => withTable((t) => t.updateCellFill(color), true)
const setTableStroke = (color: string) => withTable((t) => t.updateCellStroke(color), true)
const resetColors = () => withTable((t) => t.resetCustomColors())

const setBorderWidth = (value: number) => {
  if (!Number.isFinite(value)) return
  withTable((t) => t.updateBorderWidth(Math.max(0, value)))
}
const setPadding = (value: number) => {
  if (!Number.isFinite(value)) return
  withTable((t) => {
    t.cellPadding = Math.max(0, value)
  })
}
const setSpacing = (value: number) => {
  if (!Number.isFinite(value)) return
  withTable((t) => {
    t.cellSpacing = Math.max(0, value)
  })
}

// ─── Sizes ───

const setColumnWidth = (value: number) => {
  if (!Number.isFinite(value) || value <= 0) return
  withTable((t) => {
    const strategy = t.strategy
    if (!strategy) return
    targetSpan(t).cols.forEach((c) => {
      strategy.columnWidths[c] = Math.max(t.minCellWidth, value)
    })
    t.relayout()
  })
}

const setRowHeight = (value: number) => {
  if (!Number.isFinite(value) || value <= 0) return
  withTable((t) => {
    const strategy = t.strategy
    if (!strategy) return
    targetSpan(t).rows.forEach((r) => {
      const h = Math.max(t.getRowMinHeight(r), value)
      strategy.rowHeights[r] = h
      strategy.manualRowHeights[r] = h
    })
    t.relayout()
  })
}

const setMinHeight = (value: number) => {
  if (!Number.isFinite(value) || value <= 0) return
  withTable((t) => {
    t.minCellHeight = value
  })
}

const distributeColumns = () => withTable((t) => {
  const { cols: c } = targetSpan(t)
  t.distributeColumns(c.length > 1 ? c : undefined)
})
const distributeRows = () => withTable((t) => {
  const { rows: r } = targetSpan(t)
  t.distributeRows(r.length > 1 ? r : undefined)
})
const autoFitRows = () => withTable((t) => t.autoFitRows(targetSpan(t).rows))

// ─── Behaviour ───

const setEdgeMode = (value: any) => {
  if (value !== 'single' && value !== 'proportional') return
  withTable((t) => {
    t.edgeResizeMode = value
  })
}
const setInsertMode = (value: any) => {
  if (value !== 'redistribute' && value !== 'expand') return
  withTable((t) => {
    t.columnInsertMode = value
  })
}
const setIndicators = (value: boolean) => withTable((t) => {
  t.showInsertIndicators = value
  t.showDeleteIndicators = value
})
</script>
