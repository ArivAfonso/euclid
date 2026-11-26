<template>
  <Dialog :open="state.open" @update:open="(v) => !v && requestClose()">
    <CrispDialogContent
      class="flex flex-col overflow-hidden p-0"
      :max-width="1680"
      :width-ratio="0.97"
      :max-height="900"
      :height-ratio="0.86"
      @interact-outside="(e: Event) => e.preventDefault()"
      @escape-key-down="onEscape"
    >
     <!-- Listeners on DialogContent itself don't attach (it renders a portal), so keys are caught here. -->
     <div class="flex h-full min-h-0 flex-col" @keydown="stopUnlessEscape">
      <!-- Header -->
      <div class="flex items-center gap-3 border-b border-prop-divider px-4 py-2.5 pr-12">
        <div class="min-w-0 flex-1">
          <DialogTitle>
            {{ state.mode === 'edit' ? 'Edit chart' : 'New chart' }}
          </DialogTitle>
          <DialogDescription>
            Pick a chart type, type / paste / upload your data, then style it. The preview is exactly what goes on the page.
          </DialogDescription>
        </div>
        <span class="shrink-0 rounded-[5px] bg-prop-box px-1.5 py-0.5 text-[11px] leading-4 text-prop-label select-none">{{ presetName }}</span>
      </div>

      <!-- Body: three panes, each under a 40px bar like the sidebars' panels -->
      <div class="grid min-h-0 flex-1 grid-cols-[252px_minmax(0,1fr)_minmax(380px,32%)]">
        <!-- Types -->
        <div class="flex min-h-0 flex-col border-r border-prop-divider">
          <div :class="PANEL_BAR_CLASS">
            <h3 class="text-[11px] font-semibold text-prop-title select-none">Chart type</h3>
          </div>
          <ChartTypePicker class="min-h-0 flex-1 p-3" :model-value="draft.preset" :palette="draft.options.palette" @update:model-value="switchType" />
        </div>

        <!-- Data & settings. The data table leads the Data tab and its options follow it. -->
        <div class="flex min-h-0 min-w-0 flex-col">
          <div :class="PANEL_BAR_CLASS" role="tablist" aria-label="Chart editor">
            <button
              v-for="t in TABS"
              :key="t.id"
              type="button"
              role="tab"
              :class="TAB_CLASS"
              :aria-selected="tab === t.id"
              :data-active="tab === t.id || undefined"
              @click="tab = t.id"
            >{{ t.label }}</button>
          </div>
          <div
            class="relative min-h-0 flex-1"
            @dragenter.prevent="dropActive = true"
            @dragover.prevent="dropActive = true"
            @dragleave.self="dropActive = false"
            @drop.prevent="onDrop"
          >
            <div class="h-full overflow-y-auto">
              <div v-if="tab === 'data'">
                <div class="border-b border-prop-divider p-4">
                <ChartDataGrid
                  max-height="min(520px, 56vh)"
                  min-height="240px"
                  :data="draft.data"
                  :columns="grid.columns"
                  :rows="grid.rows"
                  :can-undo="past.length > 0"
                  :can-redo="future.length > 0"
                  :labels-editable="meta.shape === 'table'"
                  @update:data="onGridData"
                  @color="setColor"
                  @set-label="setLabelColumn"
                  @toggle-column="toggleColumn"
                  @undo="undo"
                  @redo="redo"
                >
                  <template #toolbar-start>
                    <Button size="sm" :class="cn('h-7 rounded-[5px] px-2.5 text-[11px]', RED_FILL_CLASS)" @click="pickFile"><Upload class="mr-1 h-3.5 w-3.5 stroke-[1.5]" />Upload CSV</Button>
                    <Button variant="outline" size="sm" :class="OUTLINE_BUTTON" @click="pasteOpen = true"><ClipboardPaste class="mr-1 h-3.5 w-3.5 stroke-[1.5] text-prop-icon" />Paste data</Button>
                  </template>
                  <template #toolbar-end>
                    <span class="flex-1"></span>
                    <Button variant="ghost" size="sm" class="h-7 rounded-[5px] px-2 text-[11px] text-prop-value hover:bg-prop-hover" @click="loadExample">
                      <Sparkles class="mr-1 h-3.5 w-3.5 stroke-[1.5] text-prop-icon" />Example data
                    </Button>
                    <DropdownMenu>
                      <DropdownMenuTrigger as-child>
                        <Button variant="outline" size="sm" :class="cn(OUTLINE_BUTTON, 'px-2')" aria-label="More data actions"><MoreHorizontal class="h-3.5 w-3.5 stroke-[1.5]" /></Button>
                      </DropdownMenuTrigger>
                      <DropdownMenuContent align="end" class="w-56 p-1 [&_[role=menuitem]]:py-1 [&_[role=menuitem]]:text-xs">
                        <DropdownMenuItem @select="downloadCSV"><Download class="mr-2 h-3.5 w-3.5" />Download as CSV</DropdownMenuItem>
                        <DropdownMenuItem @select="loadExample"><Sparkles class="mr-2 h-3.5 w-3.5" />Load example data</DropdownMenuItem>
                        <DropdownMenuSeparator />
                        <DropdownMenuItem @select="clearValues"><Eraser class="mr-2 h-3.5 w-3.5" />Clear values (keep headers)</DropdownMenuItem>
                        <DropdownMenuItem class="text-destructive" @select="clearAll"><Trash2 class="mr-2 h-3.5 w-3.5" />Start from an empty table</DropdownMenuItem>
                      </DropdownMenuContent>
                    </DropdownMenu>
                  </template>
                </ChartDataGrid>
                </div>
                <ChartDataSelection wide :spec="draft" @update:spec="(s) => update(s)" />
              </div>
              <ChartSettings v-else wide :spec="draft" :sections="[tab as SettingsSection]" @update:spec="update" />
            </div>

            <div
              v-if="dropActive"
              class="glass-solid pointer-events-none absolute inset-3 z-40 flex flex-col items-center justify-center gap-2 rounded-[5px] border-2 border-dashed border-prop-border-strong bg-background/90 text-[11px] font-medium text-prop-value"
            >
              <FileSpreadsheet class="h-8 w-8 stroke-[1.5] text-prop-icon" />
              Drop a CSV or TSV file to use its data
            </div>
          </div>
          <input ref="fileInput" type="file" class="hidden" :accept="DATA_FILE_ACCEPT" @change="onFile" />
        </div>

        <!-- Preview -->
        <div class="flex min-h-0 flex-col border-l border-prop-divider">
          <div :class="PANEL_BAR_CLASS" class="justify-between">
            <h3 class="text-[11px] font-semibold text-prop-title select-none">Preview</h3>
            <div :class="SEGMENTED_CLASS" role="radiogroup" aria-label="Aspect ratio">
              <button
                v-for="ratio in RATIOS"
                :key="ratio.label"
                type="button"
                role="radio"
                :class="SEGMENT_CLASS"
                class="px-2"
                :title="`${ratio.label} aspect ratio`"
                :aria-checked="activeRatio === ratio.label"
                :data-active="activeRatio === ratio.label || undefined"
                @click="setRatio(ratio.value)"
              >{{ ratio.label }}</button>
            </div>
          </div>
          <div class="min-h-0 flex-1 p-3">
            <div class="h-full rounded-[5px] bg-prop-box p-2">
              <ChartPreview :spec="draft" :width="size.width" :height="size.height" />
            </div>
          </div>
          <!-- Size on the page -->
          <div class="flex items-center justify-end gap-1.5 px-3 pb-2.5">
            <label class="relative" title="Width (px)">
              <span class="pointer-events-none absolute left-2 top-1/2 -translate-y-1/2 text-[10px] text-prop-dim">W</span>
              <input :value="size.width" type="number" min="40" aria-label="Width (px)" :class="SIZE_INPUT" @keydown.stop @change="(e: Event) => setSize('width', e)" />
            </label>
            <span class="text-[11px] text-prop-label">×</span>
            <label class="relative" title="Height (px)">
              <span class="pointer-events-none absolute left-2 top-1/2 -translate-y-1/2 text-[10px] text-prop-dim">H</span>
              <input :value="size.height" type="number" min="40" aria-label="Height (px)" :class="SIZE_INPUT" @keydown.stop @change="(e: Event) => setSize('height', e)" />
            </label>
            <span class="text-[10px] text-prop-label">px on the page</span>
          </div>
        </div>
      </div>

      <!-- Footer -->
      <div class="flex items-center justify-end gap-2 border-t border-prop-divider px-4 py-2.5">
        <Button variant="outline" class="h-7 rounded-[5px] border-prop-border bg-transparent px-3 text-[11px] hover:bg-prop-hover" @click="requestClose">Cancel</Button>
        <Button :class="cn('h-7 rounded-[5px] px-3 text-[11px]', RED_FILL_CLASS)" :disabled="applying" @click="apply">
          {{ state.mode === 'edit' ? 'Update chart' : 'Add chart to page' }}
        </Button>
      </div>
     </div>
    </CrispDialogContent>
  </Dialog>

  <ChartPasteDialog v-model:open="pasteOpen" @confirm="useData" />
  <ConfirmDialog
    ref="confirmDiscard"
    title="Discard your changes?"
    description="The chart data and settings you changed in this editor will be lost."
    confirm-text="Discard"
    cancel-text="Keep editing"
    variant="destructive"
    @confirm="close"
  />
</template>

<script lang="ts" setup>
import { computed, nextTick, onBeforeUnmount, onMounted, reactive, ref, watch } from 'vue'
import { downloadFile } from '@/utils/download'
import {
  ClipboardPaste, Download, Eraser, FileSpreadsheet, MoreHorizontal, Sparkles, Trash2, Upload,
} from 'lucide-vue-next'
import { Button } from '@/components/ui/button'
import { Dialog, DialogDescription, DialogTitle } from '@/components/ui/dialog'
import {
  PANEL_BAR_CLASS, RED_FILL_CLASS, SEGMENTED_CLASS, SEGMENT_CLASS, TAB_CLASS, TEXT_INPUT_CLASS,
  provideCompactPanel,
} from '@/components/PropertyPanel'
import { cn } from '@/lib/utils'
import CrispDialogContent from './CrispDialogContent.vue'
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { toast } from '@/components/ui/toast'
import ConfirmDialog from '@/components/ConfirmDialog.vue'
import useChartEditor from '@/hooks/useChartEditor'
import useHandleCreate from '@/hooks/useHandleCreate'
import { applyChartSpec, findChart } from '@/hooks/useChartElement'
import { CHART_EDIT_EVENT } from '@/extension/chart'
import type { ChartData, ChartSpec } from '@/utils/chart/types'
import { CHART_KINDS } from '@/utils/chart/kinds'
import { DEFAULT_PRESET_ID, getPreset } from '@/utils/chart/presets'
import { cloneSpec } from '@/utils/chart/spec'
import { createChartSpec, isPresetSample, switchChartPreset } from '@/utils/chart/create'
import { DEFAULT_SELECTION, dataToCSV } from '@/utils/chart/data'
import { gridMeta } from '@/utils/chart/meta'
import ChartDataGrid from './ChartDataGrid.vue'
import ChartDataSelection from './ChartDataSelection.vue'
import ChartPasteDialog from './ChartPasteDialog.vue'
import ChartPreview from './ChartPreview.vue'
import ChartSettings from './ChartSettings.vue'
import ChartTypePicker from './ChartTypePicker.vue'
import { DATA_FILE_ACCEPT, type GridEditMaps, applyGridEdit, readDataFile, replaceData } from './gridEdits'
import { SETTINGS_TABS, type SettingsSection } from './sections'

const { state, close, openEdit } = useChartEditor()
const { createChartElement } = useHandleCreate()

// The cards, fields, switches and dropdowns in here take the property sidebar's look (flat sections, small switches)
provideCompactPanel()

const TABS: { id: 'data' | SettingsSection; label: string }[] = [{ id: 'data', label: 'Data' }, ...SETTINGS_TABS]

/** A neutral outlined button at the data grid's toolbar height */
const OUTLINE_BUTTON = 'h-7 rounded-[5px] border-prop-border bg-transparent px-2.5 text-[11px] text-prop-value hover:bg-prop-hover'
/** The preview's width / height boxes: filled, a letter in front */
const SIZE_INPUT = cn(TEXT_INPUT_CLASS, 'w-[72px] pl-5 font-mono tabular-nums')

const RATIOS = [
  { label: '4:3', value: 3 / 4 },
  { label: '16:9', value: 9 / 16 },
  { label: '1:1', value: 1 },
  { label: '3:4', value: 4 / 3 },
]

const draft = ref<ChartSpec>(createChartSpec(DEFAULT_PRESET_ID))
const size = reactive({ width: 648, height: 486 })
const tab = ref<'data' | SettingsSection>('data')
const pasteOpen = ref(false)
const dropActive = ref(false)
const applying = ref(false)
const fileInput = ref<HTMLInputElement | null>(null)
const confirmDiscard = ref<InstanceType<typeof ConfirmDialog> | null>(null)
/** Data the user typed / imported (vs. a type's example data, which follows the type). */
const dataTouched = ref(false)
const baseline = ref('')

const meta = computed(() => CHART_KINDS[draft.value.kind])
const grid = computed(() => gridMeta(draft.value))
const presetName = computed(() => getPreset(draft.value.preset).name)
const activeRatio = computed(() => RATIOS.find((r) => Math.abs(size.height / size.width - r.value) < 0.01)?.label ?? '')
const snapshot = () => JSON.stringify([draft.value, size.width, size.height])
const dirty = computed(() => snapshot() !== baseline.value)

// ─── Undo history (data and settings together) ───

const past = ref<ChartSpec[]>([])
const future = ref<ChartSpec[]>([])
let lastLive = 0

/** Record and apply a change; a run of drag / typing updates is one undo step. */
const update = (next: ChartSpec, live = false) => {
  const now = Date.now()
  if (!(live && now - lastLive < 800)) {
    past.value.push(draft.value)
    if (past.value.length > 200) past.value.shift()
  }
  lastLive = live ? now : 0
  future.value = []
  draft.value = next
}

const undo = () => {
  const prev = past.value.pop()
  if (!prev) return
  future.value.push(draft.value)
  draft.value = prev
}

const redo = () => {
  const next = future.value.pop()
  if (!next) return
  past.value.push(draft.value)
  draft.value = next
}

// ─── Open / close ───

watch(() => state.session, async () => {
  if (!state.spec) return
  draft.value = cloneSpec(state.spec)
  size.width = Math.max(40, Math.round(state.size.width))
  size.height = Math.max(40, Math.round(state.size.height))
  past.value = []
  future.value = []
  lastLive = 0
  dataTouched.value = state.mode === 'edit' || !isPresetSample(draft.value.data, draft.value.preset)
  tab.value = 'data'
  baseline.value = snapshot()
  await nextTick()
  if (state.action === 'paste') pasteOpen.value = true
  if (state.action === 'upload') pickFile()
})

const requestClose = () => {
  if (dirty.value) confirmDiscard.value?.open()
  else close()
}

const onEscape = (e: KeyboardEvent) => {
  // Escape inside a cell editor is handled by the grid; here it only asks before discarding.
  if (dirty.value) {
    e.preventDefault()
    confirmDiscard.value?.open()
  }
}

/** Keys pressed in the editor must not reach the canvas shortcuts (Delete would delete the chart). */
const stopUnlessEscape = (e: KeyboardEvent) => {
  if (e.key !== 'Escape') e.stopPropagation()
}

// Double-clicking a chart on the canvas opens it here.
const onChartEdit = (e: Event) => {
  const id = (e as CustomEvent<{ id?: string }>).detail?.id
  const chart = findChart(id)
  if (chart && !state.open) openEdit(chart)
}
onMounted(() => window.addEventListener(CHART_EDIT_EVENT, onChartEdit))
onBeforeUnmount(() => window.removeEventListener(CHART_EDIT_EVENT, onChartEdit))

// ─── Type ───

const switchType = (presetId: string) => {
  if (presetId === draft.value.preset) return
  let next = switchChartPreset(draft.value, presetId, size.width)
  // Untouched example data follows the type, so each type shows a sensible example.
  if (!dataTouched.value && isPresetSample(draft.value.data, draft.value.preset)) {
    const preset = getPreset(presetId)
    next = { ...next, data: preset.sample(), selection: { ...DEFAULT_SELECTION, ...preset.selection } }
  }
  update(next)
}

// ─── Data ───

const onGridData = (data: ChartData, maps?: GridEditMaps) => {
  dataTouched.value = true
  update(applyGridEdit(draft.value, data, maps))
}

const useData = (data: ChartData) => {
  dataTouched.value = true
  update(replaceData(draft.value, data))
}

const loadExample = () => {
  const preset = getPreset(draft.value.preset)
  dataTouched.value = false
  update({ ...draft.value, data: preset.sample(), selection: { ...DEFAULT_SELECTION, ...preset.selection } })
}

const clearValues = () => {
  dataTouched.value = true
  update(applyGridEdit(draft.value, { headers: [...draft.value.data.headers], rows: draft.value.data.rows.map((r) => r.map(() => '')) }))
}

const clearAll = () => {
  const width = Math.max(2, draft.value.data.headers.length)
  useData({ headers: Array.from({ length: width }, () => ''), rows: Array.from({ length: 5 }, () => Array.from({ length: width }, () => '')) })
}

const setColor = (key: string, color: string) =>
  update({ ...draft.value, options: { ...draft.value.options, colors: { ...draft.value.options.colors, [key]: color } } }, true)

const setLabelColumn = (column: number) =>
  update({
    ...draft.value,
    selection: {
      ...draft.value.selection,
      labelColumn: column,
      excludedColumns: draft.value.selection.excludedColumns.filter((c) => c !== column),
    },
  })

const toggleColumn = (column: number) => {
  const excluded = new Set(draft.value.selection.excludedColumns)
  if (excluded.has(column)) excluded.delete(column)
  else excluded.add(column)
  update({ ...draft.value, selection: { ...draft.value.selection, excludedColumns: [...excluded].sort((a, b) => a - b) } })
}

const pickFile = () => fileInput.value?.click()

const importFile = async (file: File) => {
  try {
    const data = await readDataFile(file)
    useData(data)
    toast({ title: 'Data imported', description: `${data.rows.length} rows × ${data.headers.length} columns from ${file.name}` })
  } catch (err) {
    console.error('Chart data import failed:', err)
    toast({ title: 'Couldn’t read that file', description: 'Use a CSV or TSV text file.', variant: 'destructive' })
  }
}

const onFile = async (e: Event) => {
  const input = e.target as HTMLInputElement
  const file = input.files?.[0]
  input.value = ''
  if (file) await importFile(file)
}

const onDrop = async (e: DragEvent) => {
  dropActive.value = false
  const file = e.dataTransfer?.files?.[0]
  if (file) {
    await importFile(file)
    return
  }
  const text = e.dataTransfer?.getData('text/plain')
  if (text) pasteOpen.value = true
}

const downloadCSV = () => {
  const blob = new Blob([`﻿${dataToCSV(draft.value.data)}`], { type: 'text/csv;charset=utf-8' })
  downloadFile(blob, `${(draft.value.options.title || presetName.value).replace(/[^\w\- ]+/g, '').trim() || 'chart'}-data.csv`)
}

// ─── Size ───

const setRatio = (ratio: number) => {
  size.height = Math.max(40, Math.round(size.width * ratio))
}

const setSize = (key: 'width' | 'height', e: Event) => {
  const n = Math.round(Number((e.target as HTMLInputElement).value))
  if (Number.isFinite(n) && n >= 40) size[key] = Math.min(8000, n)
}

// ─── Apply ───

const apply = async () => {
  applying.value = true
  try {
    const spec = cloneSpec(draft.value)
    if (state.mode === 'create') {
      await createChartElement(spec, { width: size.width, height: size.height })
    } else {
      const chart = findChart(state.chartId)
      if (!chart) {
        toast({ title: 'Chart not found', description: 'It may have been deleted or moved to another page.', variant: 'destructive' })
        return
      }
      const width = size.width / (chart.scaleX || 1)
      const height = size.height / (chart.scaleY || 1)
      if (Math.abs(width - chart.width) > 0.5 || Math.abs(height - chart.height) > 0.5) {
        chart.set({ width, height })
        chart.setCoords()
      }
      applyChartSpec(chart, spec)
    }
    baseline.value = snapshot()
    close()
  } finally {
    applying.value = false
  }
}
</script>

<style scoped>
.kbd {
  @apply rounded border border-border bg-muted px-1 font-mono text-[10px] text-foreground;
}
</style>
