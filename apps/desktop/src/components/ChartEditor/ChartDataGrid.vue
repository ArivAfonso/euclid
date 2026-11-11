<template>
  <div class="flex flex-col min-h-0" :class="compact ? 'text-[11px]' : 'text-xs'">
    <!-- Toolbar -->
    <div class="flex items-center gap-1 flex-wrap pb-2">
      <slot name="toolbar-start" />
      <div class="flex items-center gap-0.5 rounded-md border border-border/60 p-0.5">
        <GridTool label="Insert row above" @click="insertRows('above')"><BetweenHorizontalStart class="h-3.5 w-3.5" /></GridTool>
        <GridTool label="Insert row below" @click="insertRows('below')"><BetweenHorizontalEnd class="h-3.5 w-3.5" /></GridTool>
        <GridTool label="Insert column left" @click="insertCols('left')"><BetweenVerticalStart class="h-3.5 w-3.5" /></GridTool>
        <GridTool label="Insert column right" @click="insertCols('right')"><BetweenVerticalEnd class="h-3.5 w-3.5" /></GridTool>
      </div>
      <div class="flex items-center gap-0.5 rounded-md border border-border/60 p-0.5">
        <GridTool label="Delete selected rows" :disabled="!canDeleteRows" @click="removeRows"><Rows3 class="h-3.5 w-3.5" /><Minus class="h-2.5 w-2.5 -ml-1" /></GridTool>
        <GridTool label="Delete selected columns" @click="removeCols"><Columns3 class="h-3.5 w-3.5" /><Minus class="h-2.5 w-2.5 -ml-1" /></GridTool>
        <GridTool label="Clear selected cells (Delete)" @click="clearSelection"><Eraser class="h-3.5 w-3.5" /></GridTool>
      </div>
      <div v-if="!compact" class="flex items-center gap-0.5 rounded-md border border-border/60 p-0.5">
        <GridTool label="Sort rows by this column, A → Z" @click="sortBy('asc')"><ArrowDownAZ class="h-3.5 w-3.5" /></GridTool>
        <GridTool label="Sort rows by this column, Z → A" @click="sortBy('desc')"><ArrowDownZA class="h-3.5 w-3.5" /></GridTool>
        <GridTool label="Swap rows and columns" @click="transpose"><ArrowLeftRight class="h-3.5 w-3.5" /></GridTool>
      </div>
      <div class="flex items-center gap-0.5 rounded-md border border-border/60 p-0.5">
        <GridTool label="Undo (Ctrl+Z)" :disabled="!canUndo" @click="emit('undo')"><Undo2 class="h-3.5 w-3.5" /></GridTool>
        <GridTool label="Redo (Ctrl+Y)" :disabled="!canRedo" @click="emit('redo')"><Redo2 class="h-3.5 w-3.5" /></GridTool>
      </div>
      <slot name="toolbar-end" />
    </div>

    <!-- Grid -->
    <div
      ref="scroller"
      class="glass-solid relative flex-1 min-h-0 overflow-auto rounded-md border border-border bg-background select-none outline-none"
      :class="focused ? 'ring-1 ring-primary/30' : ''"
      :style="{ maxHeight, minHeight }"
      @scroll="onScroll"
    >
      <textarea
        ref="sink"
        class="fixed left-0 top-0 h-px w-px opacity-0 pointer-events-none resize-none"
        aria-label="Chart data grid"
        tabindex="-1"
        @keydown="onSinkKey"
        @paste="onPaste"
        @copy="onCopy"
        @cut="onCut"
        @focus="focused = true"
        @blur="focused = false"
      ></textarea>
      <table class="border-separate border-spacing-0 table-fixed" :style="{ width: `${tableWidth}px` }">
        <colgroup>
          <col :style="{ width: `${numW}px` }" />
          <col v-for="c in colIndexes" :key="c" :style="{ width: `${colWidth(c)}px` }" />
        </colgroup>
        <thead>
          <!-- Column letters, types, roles and series colors -->
          <tr :style="{ height: `${rowH}px` }">
            <th
              class="sticky left-0 top-0 z-30 border-b border-r border-border bg-muted text-[10px] font-medium text-muted-foreground cursor-pointer"
              title="Select all"
              @mousedown.prevent="selectAll"
            ></th>
            <th
              v-for="c in colIndexes"
              :key="c"
              class="sticky top-0 z-20 border-b border-r border-border bg-muted px-1.5 text-left font-normal cursor-pointer"
              :class="[colInRange(c) ? 'shadow-[inset_0_0_0_100px_hsl(var(--primary)/0.1)]' : '', columns[c]?.excluded ? 'opacity-50' : '']"
              @mousedown.prevent="onColumnDown(c, $event)"
            >
              <div class="flex items-center gap-1 min-w-0">
                <span class="text-[10px] font-semibold text-muted-foreground w-3 shrink-0">{{ columnLetter(c) }}</span>
                <span
                  class="truncate rounded px-1 text-[9px] font-semibold uppercase tracking-wide"
                  :class="badgeClass(c)"
                  :title="badgeTitle(c)"
                >{{ badgeText(c) }}</span>
                <span class="flex-1"></span>
                <Popover v-if="columns[c]?.colorKey">
                  <PopoverTrigger as-child>
                    <button
                      type="button"
                      class="h-3 w-3 shrink-0 rounded-full ring-1 ring-black/10 hover:scale-125 transition-transform"
                      :style="{ backgroundColor: columns[c]?.color ?? undefined }"
                      :title="`Color of ${columns[c]?.colorKey}`"
                      @mousedown.stop
                    ></button>
                  </PopoverTrigger>
                  <ColorPickerPopoverContent side="bottom" align="end">
                    <div @keydown.stop><ColorPicker :model-value="columns[c]?.color ?? '#000000'" @update:model-value="(v: string) => emit('color', columns[c]!.colorKey!, v)" /></div>
                  </ColorPickerPopoverContent>
                </Popover>
                <DropdownMenu>
                  <DropdownMenuTrigger as-child>
                    <button type="button" class="shrink-0 rounded p-0.5 text-muted-foreground hover:bg-background hover:text-foreground" title="Column options" @mousedown.stop>
                      <ChevronDown class="h-3 w-3" />
                    </button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="end" class="w-40 p-1 [&_[role=menuitem]]:py-1 [&_[role=menuitem]]:text-xs">
                    <DropdownMenuItem v-if="labelsEditable" @select="emit('set-label', c)"><Tag class="h-3.5 w-3.5 mr-2" />Use as labels</DropdownMenuItem>
                    <DropdownMenuItem @select="emit('toggle-column', c)">
                      <component :is="columns[c]?.excluded ? Eye : EyeOff" class="h-3.5 w-3.5 mr-2" />{{ columns[c]?.excluded ? 'Show in chart' : 'Hide from chart' }}
                    </DropdownMenuItem>
                    <DropdownMenuSeparator />
                    <DropdownMenuItem @select="sortColumn(c, 'asc')"><ArrowDownAZ class="h-3.5 w-3.5 mr-2" />Sort A → Z</DropdownMenuItem>
                    <DropdownMenuItem @select="sortColumn(c, 'desc')"><ArrowDownZA class="h-3.5 w-3.5 mr-2" />Sort Z → A</DropdownMenuItem>
                    <DropdownMenuSeparator />
                    <DropdownMenuItem @select="insertColsAt(c)"><BetweenVerticalStart class="h-3.5 w-3.5 mr-2" />Insert column left</DropdownMenuItem>
                    <DropdownMenuItem @select="insertColsAt(c + 1)"><BetweenVerticalEnd class="h-3.5 w-3.5 mr-2" />Insert column right</DropdownMenuItem>
                    <DropdownMenuItem class="text-destructive" @select="deleteColsRange(c, c)"><Trash2 class="h-3.5 w-3.5 mr-2" />Delete column</DropdownMenuItem>
                  </DropdownMenuContent>
                </DropdownMenu>
              </div>
            </th>
          </tr>
          <!-- Header names (row -1) -->
          <tr :style="{ height: `${rowH}px` }">
            <th
              class="sticky left-0 z-30 border-b border-r border-border bg-muted text-[10px] font-medium text-muted-foreground"
              :style="{ top: `${rowH}px` }"
              title="Header row"
            >
              <Heading class="h-3 w-3 mx-auto opacity-60" />
            </th>
            <th
              v-for="c in colIndexes"
              :key="c"
              class="sticky z-20 border-b-2 border-r border-border bg-background p-0 text-left font-semibold"
              :style="{ top: `${rowH}px` }"
              :class="cellClass(-1, c)"
              @mousedown="onCellDown(-1, c, $event)"
              @mouseenter="onCellEnter(-1, c)"
              @dblclick="startEdit(-1, c, 'edit')"
            >
              <input
                v-if="isEditing(-1, c)"
                ref="editor"
                v-model="editValue"
                class="absolute inset-0 w-full h-full px-1.5 bg-background outline-none ring-2 ring-inset ring-violet-500 font-semibold"
                @keydown="onEditorKey"
                @blur="commitEdit()"
                @paste="onEditorPaste"
              />
              <div v-else class="truncate px-1.5" :title="cellText(-1, c)">
                {{ cellText(-1, c) }}<span v-if="!cellText(-1, c)" class="font-normal italic text-muted-foreground/60">Name</span>
              </div>
            </th>
          </tr>
        </thead>
        <tbody>
          <tr v-if="padTop > 0" :style="{ height: `${padTop}px` }"><td :colspan="width + 1"></td></tr>
          <tr v-for="r in visibleRows" :key="r" :style="{ height: `${rowH}px` }" :class="rows[r]?.excluded ? 'opacity-45' : ''">
            <td
              class="sticky left-0 z-10 border-b border-r border-border bg-muted text-center text-[10px] text-muted-foreground cursor-pointer"
              :class="rowInRange(r) ? 'shadow-[inset_0_0_0_100px_hsl(var(--primary)/0.1)] text-foreground' : ''"
              @mousedown.prevent="onRowDown(r, $event)"
            >
              <div class="relative flex items-center justify-center gap-1">
                <Popover v-if="rows[r]?.colorKey">
                  <PopoverTrigger as-child>
                    <button
                      type="button"
                      class="h-2.5 w-2.5 shrink-0 rounded-full ring-1 ring-black/10 hover:scale-125 transition-transform"
                      :style="{ backgroundColor: rows[r]?.color ?? undefined }"
                      :title="`Color of ${rows[r]?.colorKey}`"
                      @mousedown.stop
                    ></button>
                  </PopoverTrigger>
                  <ColorPickerPopoverContent side="right">
                    <div @keydown.stop><ColorPicker :model-value="rows[r]?.color ?? '#000000'" @update:model-value="(v: string) => emit('color', rows[r]!.colorKey!, v)" /></div>
                  </ColorPickerPopoverContent>
                </Popover>
                <span>{{ r + 1 }}</span>
              </div>
            </td>
            <td
              v-for="c in colIndexes"
              :key="c"
              class="relative border-b border-r border-border p-0"
              :class="cellClass(r, c)"
              @mousedown="onCellDown(r, c, $event)"
              @mouseenter="onCellEnter(r, c)"
              @dblclick="startEdit(r, c, 'edit')"
            >
              <input
                v-if="isEditing(r, c)"
                ref="editor"
                v-model="editValue"
                class="absolute inset-0 w-full h-full px-1.5 bg-background outline-none ring-2 ring-inset ring-violet-500"
                :class="isNumberColumn(c) ? 'text-right tabular-nums' : ''"
                @keydown="onEditorKey"
                @blur="commitEdit()"
                @paste="onEditorPaste"
              />
              <div
                v-else
                class="truncate px-1.5"
                :class="[isNumberColumn(c) ? 'text-right tabular-nums' : '', isInvalid(r, c) ? 'text-red-600 dark:text-red-400' : '']"
                :title="isInvalid(r, c) ? `“${cellText(r, c)}” isn’t a number, so the chart skips it` : cellText(r, c)"
              >{{ cellText(r, c) }}</div>
            </td>
          </tr>
          <tr v-if="padBottom > 0" :style="{ height: `${padBottom}px` }"><td :colspan="width + 1"></td></tr>
        </tbody>
      </table>
    </div>

    <!-- Footer -->
    <div class="flex items-center justify-between gap-2 pt-1.5">
      <div class="flex items-center gap-1">
        <Button variant="outline" size="sm" class="h-7 text-[11px] px-2" @click="appendRow"><Plus class="h-3 w-3 mr-1" />Row</Button>
        <Button variant="outline" size="sm" class="h-7 text-[11px] px-2" @click="appendColumn"><Plus class="h-3 w-3 mr-1" />Column</Button>
      </div>
      <span class="text-[10px] text-muted-foreground font-mono truncate">
        {{ selectionLabel }} · {{ rowCount }} × {{ width }}<template v-if="invalidCount"> · <span class="text-red-600 dark:text-red-400">{{ invalidCount }} not a number</span></template>
      </span>
    </div>
  </div>
</template>

<script lang="ts" setup>
import { computed, defineComponent, h, nextTick, onBeforeUnmount, onMounted, reactive, ref, watch } from 'vue'
import {
  ArrowDownAZ, ArrowDownZA, ArrowLeftRight, BetweenHorizontalEnd, BetweenHorizontalStart, BetweenVerticalEnd,
  BetweenVerticalStart, ChevronDown, Columns3, Eraser, Eye, EyeOff, Heading, Minus, Plus, Redo2, Rows3, Tag, Trash2, Undo2,
} from 'lucide-vue-next'
import { Button } from '@/components/ui/button'
import { Popover, PopoverTrigger } from '@/components/ui/popover'
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip'
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import ColorPicker from '@/components/ColorPicker/index.vue'
import ColorPickerPopoverContent from '@/components/ColorPicker/ColorPickerPopoverContent.vue'
import type { ChartData } from '@/utils/chart/types'
import type { GridColumnMeta, GridRowMeta } from '@/utils/chart/meta'
import type { GridEditMaps } from './gridEdits'
import {
  type IndexMap,
  MAX_COLS,
  MAX_ROWS,
  cell as readCell,
  clearRange,
  columnCount,
  columnLetter,
  deleteColumns,
  deleteRows,
  deletionMap,
  ensureSize,
  getRange,
  insertColumns,
  insertRows as insertRowsAt,
  insertionMap,
  isNumeric,
  parseDelimited,
  pasteMatrix,
  setCell,
  sortRowsBy,
  toDelimited,
  transposeData,
} from '@/utils/chart/data'

const props = withDefaults(defineProps<{
  data: ChartData
  columns?: GridColumnMeta[]
  rows?: GridRowMeta[]
  compact?: boolean
  maxHeight?: string
  minHeight?: string
  canUndo?: boolean
  canRedo?: boolean
  /** Whether the "Use as labels" column action applies to this chart. */
  labelsEditable?: boolean
}>(), {
  columns: () => [],
  rows: () => [],
  compact: false,
  maxHeight: undefined,
  minHeight: undefined,
  canUndo: false,
  canRedo: false,
  labelsEditable: true,
})

const emit = defineEmits<{
  'update:data': [data: ChartData, maps?: GridEditMaps]
  color: [key: string, color: string]
  'set-label': [column: number]
  'toggle-column': [column: number]
  undo: []
  redo: []
}>()

/** Compact icon button with a tooltip. */
const GridTool = defineComponent({
  props: { label: { type: String, required: true }, disabled: Boolean },
  emits: ['click'],
  setup(p, { slots, emit: e }) {
    return () => h(TooltipProvider, { delayDuration: 300 }, () => h(Tooltip, null, () => [
      h(TooltipTrigger, { asChild: true }, () => h('button', {
        type: 'button',
        class: 'inline-flex h-6 min-w-6 items-center justify-center rounded px-1 text-muted-foreground hover:bg-muted hover:text-foreground disabled:opacity-40 disabled:pointer-events-none',
        disabled: p.disabled,
        'aria-label': p.label,
        onMousedown: (ev: MouseEvent) => ev.preventDefault(),
        onClick: () => e('click'),
      }, slots.default?.())),
      h(TooltipContent, { side: 'bottom', class: 'text-xs' }, () => p.label),
    ]))
  },
})

// ─── Geometry ───

const rowH = computed(() => (props.compact ? 26 : 30))
const numW = computed(() => (props.compact ? 34 : 44))
const width = computed(() => Math.max(1, columnCount(props.data)))
const rowCount = computed(() => props.data.rows.length)
const colIndexes = computed(() => Array.from({ length: width.value }, (_, i) => i))
const colWidth = (c: number) => {
  const label = props.columns[c]?.isLabel || props.columns[c]?.type === 'text'
  if (props.compact) return label ? 110 : 84
  return label ? 176 : 136
}
const tableWidth = computed(() => numW.value + colIndexes.value.reduce((sum, c) => sum + colWidth(c), 0))

const scroller = ref<HTMLDivElement | null>(null)
const sink = ref<HTMLTextAreaElement | null>(null)
const editor = ref<HTMLInputElement[] | HTMLInputElement | null>(null)
const focused = ref(false)
const scrollTop = ref(0)
const viewportH = ref(400)

// Only render the rows in view (big CSV imports stay fast).
const OVERSCAN = 12
const firstRow = computed(() => Math.max(0, Math.floor((scrollTop.value - rowH.value * 2) / rowH.value) - OVERSCAN))
const lastRow = computed(() => Math.min(rowCount.value - 1, Math.ceil((scrollTop.value + viewportH.value) / rowH.value) + OVERSCAN))
const visibleRows = computed(() => {
  const out: number[] = []
  for (let r = firstRow.value; r <= lastRow.value; r++) out.push(r)
  return out
})
const padTop = computed(() => firstRow.value * rowH.value)
const padBottom = computed(() => Math.max(0, (rowCount.value - 1 - lastRow.value) * rowH.value))

const onScroll = () => {
  scrollTop.value = scroller.value?.scrollTop ?? 0
}

let resizeObserver: ResizeObserver | null = null
onMounted(() => {
  if (!scroller.value) return
  viewportH.value = scroller.value.clientHeight
  resizeObserver = new ResizeObserver(() => {
    viewportH.value = scroller.value?.clientHeight ?? viewportH.value
  })
  resizeObserver.observe(scroller.value)
})

// ─── Cells ───

/**
 * The parent re-renders with new data a tick after an edit is emitted; until
 * then, operations work on the last committed data so quick successive edits
 * (type, Enter, insert row …) don't drop each other.
 */
let localData: ChartData | null = null
const cur = () => localData ?? props.data
watch(() => props.data, () => {
  localData = null
})

const cellText = (r: number, c: number) => readCell(cur(), r, c)
const isNumberColumn = (c: number) => props.columns[c]?.type === 'number' && !props.columns[c]?.isLabel
const isInvalid = (r: number, c: number) => {
  if (!isNumberColumn(c)) return false
  const v = cellText(r, c).trim()
  return !!v && !isNumeric(v)
}
const invalidCount = computed(() => {
  let n = 0
  props.data.rows.forEach((row, r) => row.forEach((_, c) => isInvalid(r, c) && n++))
  return n
})

const badgeText = (c: number) => {
  const meta = props.columns[c]
  if (!meta) return ''
  if (meta.isLabel) return 'Labels'
  if (meta.role) return meta.role
  return meta.type === 'number' ? '123' : meta.type === 'text' ? 'ABC' : '—'
}
const badgeTitle = (c: number) => {
  const meta = props.columns[c]
  if (!meta) return ''
  if (meta.excluded) return 'Hidden from the chart'
  if (meta.isLabel) return 'Category labels'
  if (meta.role) return `Used as ${meta.role}`
  return meta.type === 'number' ? 'Numbers: plotted as a series' : meta.type === 'text' ? 'Text' : 'Empty column'
}
const badgeClass = (c: number) => {
  const meta = props.columns[c]
  if (!meta) return ''
  if (meta.isLabel) return 'bg-foreground/10 text-foreground'
  if (meta.role === 'Unused') return 'bg-muted-foreground/10 text-muted-foreground line-through'
  if (meta.role) return 'bg-violet-500/15 text-violet-700 dark:text-violet-300'
  return 'text-muted-foreground'
}

// ─── Selection ───

/** (r1, c1) is the active cell; (r2, c2) the other corner of the range. Row -1 is the header. */
const sel = reactive({ r1: 0, c1: 0, r2: 0, c2: 0 })
const range = computed(() => ({
  top: Math.min(sel.r1, sel.r2),
  bottom: Math.max(sel.r1, sel.r2),
  left: Math.min(sel.c1, sel.c2),
  right: Math.max(sel.c1, sel.c2),
}))
const inRange = (r: number, c: number) => r >= range.value.top && r <= range.value.bottom && c >= range.value.left && c <= range.value.right
const colInRange = (c: number) => c >= range.value.left && c <= range.value.right
const rowInRange = (r: number) => r >= range.value.top && r <= range.value.bottom
const isMulti = computed(() => range.value.top !== range.value.bottom || range.value.left !== range.value.right)
const canDeleteRows = computed(() => range.value.bottom >= 0 && rowCount.value > 1)

const selectionLabel = computed(() => {
  const name = (r: number, c: number) => `${columnLetter(c)}${r < 0 ? 'H' : r + 1}`
  const { top, bottom, left, right } = range.value
  return isMulti.value ? `${name(top, left)}:${name(bottom, right)}` : name(sel.r1, sel.c1)
})

const cellClass = (r: number, c: number) => {
  const active = r === sel.r1 && c === sel.c1
  return [
    props.columns[c]?.excluded ? 'opacity-50' : '',
    inRange(r, c) && isMulti.value ? 'bg-violet-500/10' : '',
    active && !isEditing(r, c) ? 'outline outline-2 -outline-offset-2 outline-violet-500' : '',
    // Lift the active body cell over its neighbours, but keep it under the sticky header.
    active && r >= 0 ? 'z-[5]' : '',
    isInvalid(r, c) ? 'bg-red-500/5' : '',
    'cursor-cell',
  ]
}

const clampRow = (r: number) => Math.max(-1, Math.min(rowCount.value - 1, r))
const clampCol = (c: number) => Math.max(0, Math.min(width.value - 1, c))

const setActive = (r: number, c: number, extend = false) => {
  r = clampRow(r)
  c = clampCol(c)
  if (extend) {
    sel.r2 = r
    sel.c2 = c
  } else {
    sel.r1 = sel.r2 = r
    sel.c1 = sel.c2 = c
  }
  scrollIntoView(extend ? sel.r2 : sel.r1, extend ? sel.c2 : sel.c1)
}

const scrollIntoView = (r: number, c: number) => {
  const el = scroller.value
  if (!el) return
  const headerH = rowH.value * 2
  if (r >= 0) {
    const top = headerH + r * rowH.value
    if (top - headerH < el.scrollTop) el.scrollTop = top - headerH
    else if (top + rowH.value > el.scrollTop + el.clientHeight) el.scrollTop = top + rowH.value - el.clientHeight
  }
  let left = numW.value
  for (let i = 0; i < c; i++) left += colWidth(i)
  const right = left + colWidth(c)
  if (left - numW.value < el.scrollLeft) el.scrollLeft = left - numW.value
  else if (right > el.scrollLeft + el.clientWidth) el.scrollLeft = right - el.clientWidth
}

const focusSink = () => sink.value?.focus({ preventScroll: true })

let dragging = false
const stopDrag = () => {
  dragging = false
}
onMounted(() => window.addEventListener('mouseup', stopDrag))

const onCellDown = (r: number, c: number, e: MouseEvent) => {
  if (isEditing(r, c)) return
  e.preventDefault()
  if (editing.value) commitEdit(false)
  if (e.button !== 0) return
  setActive(r, c, e.shiftKey)
  dragging = true
  focusSink()
}
const onCellEnter = (r: number, c: number) => {
  if (!dragging) return
  sel.r2 = r
  sel.c2 = c
}
const onRowDown = (r: number, e: MouseEvent) => {
  if (editing.value) commitEdit(false)
  if (e.shiftKey) {
    sel.r2 = r
  } else {
    sel.r1 = sel.r2 = r
  }
  sel.c1 = 0
  sel.c2 = width.value - 1
  focusSink()
}
const onColumnDown = (c: number, e: MouseEvent) => {
  if (editing.value) commitEdit(false)
  if (e.shiftKey) {
    sel.c2 = c
  } else {
    sel.c1 = sel.c2 = c
  }
  sel.r1 = -1
  sel.r2 = rowCount.value - 1
  focusSink()
}
const selectAll = () => {
  if (editing.value) commitEdit(false)
  sel.r1 = -1
  sel.c1 = 0
  sel.r2 = rowCount.value - 1
  sel.c2 = width.value - 1
  focusSink()
}

// Keep the selection inside the grid when the data shrinks.
watch([rowCount, width], () => {
  sel.r1 = clampRow(sel.r1)
  sel.r2 = clampRow(sel.r2)
  sel.c1 = clampCol(sel.c1)
  sel.c2 = clampCol(sel.c2)
})

// ─── Editing ───

const editing = ref<{ r: number; c: number; mode: 'enter' | 'edit' } | null>(null)
const editValue = ref('')
const isEditing = (r: number, c: number) => editing.value?.r === r && editing.value?.c === c

const focusEditor = async (caretAtEnd = true) => {
  await nextTick()
  const el = Array.isArray(editor.value) ? editor.value[0] : editor.value
  if (!el) return
  el.focus({ preventScroll: true })
  if (caretAtEnd) {
    const n = el.value.length
    el.setSelectionRange(n, n)
  } else {
    el.select()
  }
}

const startEdit = (r: number, c: number, mode: 'enter' | 'edit', initial?: string) => {
  setActive(r, c)
  editing.value = { r, c, mode }
  editValue.value = initial ?? cellText(r, c)
  focusEditor(true)
}

const commit = (next: ChartData, maps?: GridEditMaps) => {
  localData = next
  emit('update:data', next, maps)
}

/** Structural edits first save the cell being typed in. */
const flushEdit = () => {
  if (editing.value) commitEdit(false)
}

const commitEdit = (refocus = true) => {
  const state = editing.value
  if (!state) return
  editing.value = null
  if (editValue.value !== cellText(state.r, state.c)) commit(setCell(cur(), state.r, state.c, editValue.value))
  if (refocus) focusSink()
}

const cancelEdit = () => {
  editing.value = null
  focusSink()
}

/** Move after committing; walking off the last row adds one (fast data entry). */
const moveFrom = (dr: number, dc: number) => {
  let r = sel.r1 + dr
  let c = sel.c1 + dc
  if (dc > 0 && c >= width.value) {
    c = 0
    r += 1
  } else if (dc < 0 && c < 0) {
    c = width.value - 1
    r -= 1
  }
  if (r >= rowCount.value && rowCount.value < MAX_ROWS) {
    commit(ensureSize(cur(), r + 1, width.value))
    nextTick(() => setActive(r, c))
    return
  }
  setActive(r, c)
}

const onEditorKey = (e: KeyboardEvent) => {
  e.stopPropagation()
  const state = editing.value
  if (!state) return
  if (e.key === 'Escape') {
    e.preventDefault()
    cancelEdit()
  } else if (e.key === 'Enter') {
    e.preventDefault()
    commitEdit()
    moveFrom(e.shiftKey ? -1 : 1, 0)
  } else if (e.key === 'Tab') {
    e.preventDefault()
    commitEdit()
    moveFrom(0, e.shiftKey ? -1 : 1)
  } else if (state.mode === 'enter' && ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.key)) {
    // Typed straight into the cell: arrows move on, like a spreadsheet.
    e.preventDefault()
    commitEdit()
    const [dr, dc] = { ArrowUp: [-1, 0], ArrowDown: [1, 0], ArrowLeft: [0, -1], ArrowRight: [0, 1] }[e.key] as [number, number]
    moveFrom(dr, dc)
  }
}

const onEditorPaste = (e: ClipboardEvent) => {
  const text = e.clipboardData?.getData('text/plain') ?? ''
  if (!/[\t\n]/.test(text.replace(/\n$/, ''))) return
  // A block of cells pasted into a cell fills the grid from there.
  e.preventDefault()
  const state = editing.value
  editing.value = null
  if (state) pasteAt(state.r, state.c, text)
  focusSink()
}

// ─── Keyboard (grid focused) ───

const onSinkKey = (e: KeyboardEvent) => {
  // The editor never lets keys reach canvas shortcuts (Delete, Ctrl+Z …).
  e.stopPropagation()
  const ctrl = e.ctrlKey || e.metaKey
  const key = e.key
  const arrows: Record<string, [number, number]> = { ArrowUp: [-1, 0], ArrowDown: [1, 0], ArrowLeft: [0, -1], ArrowRight: [0, 1] }

  if (arrows[key]) {
    e.preventDefault()
    const [dr, dc] = arrows[key]
    const fromR = e.shiftKey ? sel.r2 : sel.r1
    const fromC = e.shiftKey ? sel.c2 : sel.c1
    let r = fromR + dr
    let c = fromC + dc
    if (ctrl) {
      if (dr) r = dr > 0 ? rowCount.value - 1 : -1
      if (dc) c = dc > 0 ? width.value - 1 : 0
    }
    setActive(r, c, e.shiftKey)
    return
  }
  if (ctrl && key.toLowerCase() === 'a') {
    e.preventDefault()
    selectAll()
    return
  }
  if (ctrl && key.toLowerCase() === 'z') {
    e.preventDefault()
    if (e.shiftKey) emit('redo')
    else emit('undo')
    return
  }
  if (ctrl && key.toLowerCase() === 'y') {
    e.preventDefault()
    emit('redo')
    return
  }
  if (ctrl && ['c', 'x', 'v'].includes(key.toLowerCase())) {
    // Let the browser fire copy / cut / paste on the sink.
    prepareClipboard()
    return
  }
  if (key === 'Tab') {
    e.preventDefault()
    moveFrom(0, e.shiftKey ? -1 : 1)
    return
  }
  if (key === 'Enter' || key === 'F2') {
    e.preventDefault()
    if (key === 'Enter' && e.shiftKey) moveFrom(-1, 0)
    else startEdit(sel.r1, sel.c1, 'edit')
    return
  }
  if (key === 'Delete' || key === 'Backspace') {
    e.preventDefault()
    clearSelection()
    return
  }
  if (key === 'Home') {
    e.preventDefault()
    setActive(ctrl ? -1 : sel.r1, 0, e.shiftKey)
    return
  }
  if (key === 'End') {
    e.preventDefault()
    setActive(ctrl ? rowCount.value - 1 : sel.r1, width.value - 1, e.shiftKey)
    return
  }
  if (key.length === 1 && !ctrl && !e.altKey) {
    // Typing replaces the cell, like a spreadsheet.
    e.preventDefault()
    startEdit(sel.r1, sel.c1, 'enter', key)
  }
}

// ─── Clipboard ───

const selectedTSV = () => {
  const { top, bottom, left, right } = range.value
  return toDelimited(getRange(cur(), top, left, bottom, right), '\t')
}

/** Give the sink a selection so the browser fires copy/cut on it. */
const prepareClipboard = () => {
  const el = sink.value
  if (!el) return
  el.value = selectedTSV() || ' '
  el.select()
}

const onCopy = (e: ClipboardEvent) => {
  e.preventDefault()
  e.clipboardData?.setData('text/plain', selectedTSV())
}

const onCut = (e: ClipboardEvent) => {
  onCopy(e)
  clearSelection()
}

const onPaste = (e: ClipboardEvent) => {
  e.preventDefault()
  const text = e.clipboardData?.getData('text/plain') ?? ''
  if (sink.value) sink.value.value = ''
  if (!text) return
  const { top, left, bottom, right } = range.value
  const matrix = parseDelimited(text, text.includes('\t') ? '\t' : undefined)
  if (matrix.length === 1 && matrix[0].length === 1 && isMulti.value) {
    // One value fills the whole selection.
    let next = cur()
    for (let r = top; r <= bottom; r++) for (let c = left; c <= right; c++) next = setCell(next, r, c, matrix[0][0])
    commit(next)
    return
  }
  pasteAt(top, left, text, matrix)
}

const pasteAt = (r: number, c: number, text: string, parsed?: string[][]) => {
  const matrix = (parsed ?? parseDelimited(text, text.includes('\t') ? '\t' : undefined))
    .slice(0, MAX_ROWS)
    .map((row) => row.slice(0, MAX_COLS))
  if (!matrix.length) return
  commit(pasteMatrix(cur(), r, c, matrix))
  nextTick(() => {
    sel.r1 = r
    sel.c1 = c
    sel.r2 = clampRow(r + matrix.length - 1)
    sel.c2 = clampCol(c + Math.max(...matrix.map((row) => row.length)) - 1)
  })
}

// ─── Structure ───

const clearSelection = () => {
  flushEdit()
  const { top, bottom, left, right } = range.value
  commit(clearRange(cur(), top, left, bottom, right))
}

const insertRows = (where: 'above' | 'below') => {
  flushEdit()
  const { top, bottom } = range.value
  const count = Math.max(1, bottom - Math.max(0, top) + 1)
  const at = where === 'above' ? Math.max(0, top) : Math.max(0, bottom + 1)
  commit(insertRowsAt(cur(), at, count), { rows: insertionMap(cur().rows.length, at, count) })
  nextTick(() => setActive(at, sel.c1))
}

const appendRow = () => {
  flushEdit()
  commit(insertRowsAt(cur(), cur().rows.length, 1))
  nextTick(() => setActive(rowCount.value - 1, 0))
}

const removeRows = () => {
  flushEdit()
  const top = Math.max(0, range.value.top)
  const bottom = range.value.bottom
  if (bottom < 0) return
  commit(deleteRows(cur(), top, bottom), { rows: deletionMap(cur().rows.length, top, bottom) })
  nextTick(() => setActive(Math.min(top, rowCount.value - 1), sel.c1))
}

const insertColsAt = (at: number, count = 1) => {
  flushEdit()
  if (columnCount(cur()) + count > MAX_COLS) return
  commit(insertColumns(cur(), at, count), { columns: insertionMap(columnCount(cur()), at, count) })
  nextTick(() => setActive(sel.r1, at))
}

const insertCols = (where: 'left' | 'right') => {
  const { left, right } = range.value
  const count = right - left + 1
  insertColsAt(where === 'left' ? left : right + 1, count)
}

const appendColumn = () => insertColsAt(width.value)

const deleteColsRange = (from: number, to: number) => {
  flushEdit()
  commit(deleteColumns(cur(), from, to), { columns: deletionMap(columnCount(cur()), from, to) })
  nextTick(() => setActive(sel.r1, Math.min(from, width.value - 1)))
}

const removeCols = () => deleteColsRange(range.value.left, range.value.right)

const sortColumn = (c: number, dir: 'asc' | 'desc') => {
  flushEdit()
  commit(sortRowsBy(cur(), c, dir))
}
const sortBy = (dir: 'asc' | 'desc') => sortColumn(sel.c1, dir)

const transpose = () => {
  flushEdit()
  // Rows become columns: the old row/column choices no longer line up.
  commit(transposeData(cur()), { reset: true })
  nextTick(() => setActive(0, 0))
}

onBeforeUnmount(() => {
  window.removeEventListener('mouseup', stopDrag)
  resizeObserver?.disconnect()
})

defineExpose({ focus: focusSink, selectCell: (r: number, c: number) => setActive(r, c) })
</script>
