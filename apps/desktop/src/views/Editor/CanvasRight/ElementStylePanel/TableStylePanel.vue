<template>
  <div v-if="table" class="table-style-panel select-none">
    <!-- v-show, not v-if: rebuilding these on every reselect was most of the selection lag -->
    <div v-show="isTableActive">
      <ElementPosition />
    </div>

    <!-- Selection & structure -->
    <PanelSection title="Cells">
      <template #actions>
        <span
          class="mr-1 max-w-[120px] truncate font-mono text-[11px] text-prop-dim"
          :title="hasSelection ? 'Styles apply to the selected cells' : 'Styles apply to the whole table'"
        >{{ selectionLabel }}</span>
      </template>
      <PropRow label="Select">
        <div :class="ICON_GROUP_CLASS">
          <PropIconButton label="Select all cells" @click="selectAll"><Grid3x3 /></PropIconButton>
          <PropIconButton label="Select row" :disabled="!hasSelection" @click="selectRow"><Rows3 /></PropIconButton>
          <PropIconButton label="Select column" :disabled="!hasSelection" @click="selectColumn"><Columns3 /></PropIconButton>
          <PropIconButton label="Deselect" :disabled="!hasSelection" @click="clearSelection"><SquareDashed /></PropIconButton>
          <PropIconButton label="Edit cell text" @click="editCell"><Pencil /></PropIconButton>
          <PropIconButton label="Clear text" @click="clearContent"><Eraser /></PropIconButton>
        </div>
      </PropRow>
      <PropRow label="Insert">
        <div :class="ICON_GROUP_CLASS">
          <PropIconButton label="Insert row above" @click="insertRow('above')"><BetweenHorizontalStart /></PropIconButton>
          <PropIconButton label="Insert row below" @click="insertRow('below')"><BetweenHorizontalEnd /></PropIconButton>
          <PropIconButton label="Insert column left" @click="insertColumn('left')"><BetweenVerticalStart /></PropIconButton>
          <PropIconButton label="Insert column right" @click="insertColumn('right')"><BetweenVerticalEnd /></PropIconButton>
        </div>
      </PropRow>
      <PropRow label="Edit">
        <div :class="ICON_GROUP_CLASS">
          <PropIconButton label="Delete row" :disabled="!hasSelection || rows <= 1" @click="deleteRows"><Rows2 /><Minus class="-ml-1 !h-2.5 !w-2.5" /></PropIconButton>
          <PropIconButton label="Delete column" :disabled="!hasSelection || cols <= 1" @click="deleteColumns"><Columns2 /><Minus class="-ml-1 !h-2.5 !w-2.5" /></PropIconButton>
          <PropIconButton label="Merge cells" :disabled="!canMerge" @click="mergeCells"><TableCellsMerge /></PropIconButton>
          <PropIconButton label="Unmerge cells" :disabled="!canUnmerge" @click="unmergeCells"><TableCellsSplit /></PropIconButton>
        </div>
      </PropRow>
      <PropRow label="Grid">
        <PropNumber :icon="Rows3" title="Rows" :min="1" :max="200" :precision="0" :model-value="rows" @commit="(value) => setGrid(value, cols)" />
        <PropNumber :icon="Columns3" title="Columns" :min="1" :max="50" :precision="0" :model-value="cols" @commit="(value) => setGrid(rows, value)" />
      </PropRow>
    </PanelSection>

    <!-- Text -->
    <PanelSection v-if="style" title="Text">
      <PropRow label="Font">
        <VirtualizedFontSelect
          class="min-w-0 flex-1"
          :trigger-class="FIELD_TRIGGER_CLASS"
          :model-value="style.fontFamily"
          @update:model-value="(val: string) => val && setFontFamily(val)"
        />
        <PropNumber
          class="w-[72px] flex-none"
          :icon="ALargeSmall"
          title="Font size"
          :min="1"
          :max="2000"
          :precision="0"
          :options="FONT_SIZES"
          :model-value="round(style.fontSize)"
          @update:model-value="(val) => setNumberStyle('fontSize', String(val), 1)"
        />
      </PropRow>
      <PropRow label="Spacing">
        <PropNumber
          :icon="LineHeightIcon"
          title="Line height"
          :min="0.5"
          :max="10"
          :step="0.1"
          :drag-step="0.02"
          :precision="2"
          :options="LINE_HEIGHTS"
          :model-value="round(style.lineHeight, 2)"
          @update:model-value="(val) => setNumberStyle('lineHeight', String(val), 0.5)"
        />
        <PropNumber
          :icon="LetterSpacingIcon"
          title="Letter spacing"
          :min="-200"
          :max="2000"
          :precision="0"
          :options="CHAR_SPACINGS"
          :model-value="round(style.charSpacing)"
          @update:model-value="(val) => setNumberStyle('charSpacing', String(val), -200)"
        />
      </PropRow>
      <PropRow label="Format">
        <div :class="ICON_GROUP_CLASS">
          <PropIconButton label="Bold" :active="isBold" @click="applyStyle({ fontWeight: isBold ? 'normal' : 'bold' })"><Bold /></PropIconButton>
          <PropIconButton label="Italic" :active="style.fontStyle === 'italic'" @click="applyStyle({ fontStyle: style.fontStyle === 'italic' ? 'normal' : 'italic' })"><Italic /></PropIconButton>
          <PropIconButton label="Underline" :active="style.underline" @click="applyStyle({ underline: !style.underline })"><Underline /></PropIconButton>
          <PropIconButton label="Strikethrough" :active="style.linethrough" @click="applyStyle({ linethrough: !style.linethrough })"><Strikethrough /></PropIconButton>
        </div>
      </PropRow>
      <PropRow label="Align">
        <div :class="ICON_GROUP_CLASS">
          <PropIconButton v-for="opt in H_ALIGN" :key="opt.value" :label="opt.label" :active="style.textAlign === opt.value" @click="applyStyle({ textAlign: opt.value })">
            <component :is="opt.icon" />
          </PropIconButton>
        </div>
        <div :class="ICON_GROUP_CLASS">
          <PropIconButton v-for="opt in V_ALIGN" :key="opt.value" :label="opt.label" :active="style.verticalAlign === opt.value" @click="applyStyle({ verticalAlign: opt.value })">
            <component :is="opt.icon" />
          </PropIconButton>
        </div>
      </PropRow>
      <PropRow label="Color">
        <PropColor label="Text color" :model-value="style.textFill" @update:model-value="(c) => applyStyle({ textFill: c }, true)" />
      </PropRow>
    </PanelSection>

    <!-- Cell colors -->
    <PanelSection v-if="style" title="Cell">
      <PropRow label="Fill">
        <PropColor label="Cell fill" alpha :model-value="style.fill" @update:model-value="(c) => applyStyle({ fill: c }, true)" />
      </PropRow>
      <PropRow label="Border">
        <PropColor label="Cell border" alpha :model-value="style.stroke" @update:model-value="(c) => applyStyle({ stroke: c }, true)" />
      </PropRow>
    </PanelSection>

    <!-- Table appearance -->
    <PanelSection title="Table">
      <template #actions>
        <PropIconButton label="Reset cell colors" @click="resetColors"><RotateCcw /></PropIconButton>
      </template>
      <div class="grid grid-cols-4 gap-1 pb-1">
        <button
          v-for="preset in TablePresets"
          :key="preset.id"
          type="button"
          class="cursor-pointer rounded-[4px] p-0.5 ring-1 ring-inset ring-black/10 transition-colors hover:ring-foreground/40 dark:ring-white/10"
          :title="preset.name"
          :aria-label="`Apply ${preset.name}`"
          @click="applyPreset(preset)"
        >
          <TablePresetPreview :preset="preset" class="w-full" />
        </button>
      </div>
      <PropRow label="Fill">
        <PropColor label="Table fill" alpha :model-value="tableProps.cellFill" @update:model-value="setTableFill" />
      </PropRow>
      <PropRow label="Borders">
        <PropColor label="Table borders" alpha :model-value="tableProps.cellStroke" @update:model-value="setTableStroke" />
      </PropRow>
      <PropRow label="Spacing">
        <PropNumber :icon="StrokeWeightIcon" title="Border width" :min="0" :max="40" :step="0.5" :precision="1" :model-value="round(tableProps.cellStrokeWidth, 1)" @commit="setBorderWidth" />
        <PropNumber :icon="Scan" title="Cell padding" :min="0" :max="200" :precision="0" :model-value="round(tableProps.cellPadding)" @commit="setPadding" />
        <PropNumber :icon="Grid2x2" title="Cell spacing" :min="0" :max="200" :precision="0" :model-value="round(tableProps.cellSpacing)" @commit="setSpacing" />
      </PropRow>
    </PanelSection>

    <!-- Dimensions -->
    <PanelSection title="Cell size">
      <PropRow label="Size">
        <PropNumber prefix="W" :title="hasSelection ? 'Width of the selected columns' : 'Width of every column'" :min="1" :model-value="dimensions.colWidth" @commit="setColumnWidth" />
        <PropNumber prefix="H" :title="hasSelection ? 'Height of the selected rows' : 'Height of every row'" :min="1" :model-value="dimensions.rowHeight" @commit="setRowHeight" />
      </PropRow>
      <!-- Min height and distribute side by side, on one grid like the other two-column rows -->
      <PropRow>
        <div class="grid min-w-0 flex-1 grid-cols-2 gap-2">
          <PropField label="Min height">
            <PropNumber :icon="ArrowDownToLine" title="Minimum row height" :min="1" :model-value="dimensions.minHeight" @commit="setMinHeight" />
          </PropField>
          <PropField label="Distribute">
            <div :class="ICON_GROUP_CLASS">
              <PropIconButton label="Even column widths" @click="distributeColumns"><AlignHorizontalSpaceAround /></PropIconButton>
              <PropIconButton label="Even row heights" @click="distributeRows"><AlignVerticalSpaceAround /></PropIconButton>
              <PropIconButton label="Fit rows to text" @click="autoFitRows"><FoldVertical /></PropIconButton>
            </div>
          </PropField>
        </div>
      </PropRow>
    </PanelSection>

    <!-- Behaviour -->
    <PanelSection title="Behaviour" collapsible :default-open="false">
      <PropRow label="Side drag">
        <PropSelect
          aria-label="Side handles resize"
          :model-value="tableProps.edgeResizeMode"
          :options="[{ label: 'Outer cell', value: 'single' }, { label: 'All cells', value: 'proportional' }]"
          @update:model-value="setEdgeMode"
        />
      </PropRow>
      <PropRow label="New cols">
        <PropSelect
          aria-label="New columns"
          :model-value="tableProps.columnInsertMode"
          :options="[{ label: 'Keep width', value: 'redistribute' }, { label: 'Grow table', value: 'expand' }]"
          @update:model-value="setInsertMode"
        />
      </PropRow>
      <PropRow label="+/− handles">
        <Switch :class="SMALL_SWITCH_CLASS" :checked="tableProps.showIndicators" aria-label="Show + / − handles" @update:checked="setIndicators" />
      </PropRow>
    </PanelSection>

    <div v-show="isTableActive">
      <!-- Keyed by table: they read their initial values once, on creation. -->
      <ElementOpacity :key="`opacity-${tableKey}`" />
      <ElementShadow :key="`shadow-${tableKey}`" :hasShadow="!!table.shadow" />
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
import TablePresetPreview from '@/views/Editor/CanvasLeft/Menu/components/TableComponents/TablePresetPreview.vue'
import VirtualizedFontSelect from '@/components/VirtualizedFontSelect.vue'
import { Switch } from '@/components/ui/switch'
import {
  PanelSection, PropRow, PropField, PropNumber, PropColor, PropSelect, PropIconButton,
  ICON_GROUP_CLASS, FIELD_TRIGGER_CLASS, SMALL_SWITCH_CLASS,
  StrokeWeightIcon, LineHeightIcon, LetterSpacingIcon,
} from '@/components/PropertyPanel'
import {
  AlignCenter, AlignHorizontalSpaceAround, AlignJustify, AlignLeft, AlignRight, AlignVerticalSpaceAround,
  AlignVerticalJustifyCenter, AlignVerticalJustifyEnd, AlignVerticalJustifyStart,
  ALargeSmall, ArrowDownToLine, BetweenHorizontalEnd, BetweenHorizontalStart, BetweenVerticalEnd, BetweenVerticalStart,
  Bold, Columns2, Columns3, Eraser, FoldVertical, Grid2x2, Grid3x3, Italic, Minus,
  Pencil, RotateCcw, Rows2, Rows3, Scan, SquareDashed, Strikethrough, TableCellsMerge, TableCellsSplit, Underline,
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
const { canvasObject } = storeToRefs(mainStore)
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
