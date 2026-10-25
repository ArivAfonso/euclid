<template>
  <div v-if="chart && spec" class="space-y-3 select-none" @keydown="stopUnlessEscape">
    <!-- v-show, not v-if: rebuilding these on every reselect is slow -->
    <div v-show="isActive">
      <ElementPosition />
    </div>

    <!-- Type & editor -->
    <SettingsCard title="Chart">
      <template #action>
        <Badge variant="secondary" class="text-[10px] px-1.5 py-0">{{ presetName }}</Badge>
      </template>
      <Button size="sm" class="h-8 w-full text-xs" @click="openEditor()">
        <Maximize2 class="mr-1.5 h-3.5 w-3.5" />Open chart editor
      </Button>
      <Popover v-model:open="typeOpen">
        <PopoverTrigger as-child>
          <Button variant="outline" size="sm" class="h-8 w-full justify-between text-xs">
            <span class="flex items-center gap-1.5"><ChartColumnBig class="h-3.5 w-3.5" />Change type</span>
            <ChevronDown class="h-3.5 w-3.5 opacity-60" />
          </Button>
        </PopoverTrigger>
        <PopoverContent side="left" align="start" class="h-[480px] w-[340px] p-3">
          <ChartTypePicker class="h-full" :model-value="spec.preset" :palette="spec.options.palette" :columns="3" @update:model-value="switchType" />
        </PopoverContent>
      </Popover>
    </SettingsCard>

    <!-- Quick data editing -->
    <SettingsCard title="Data">
      <template #action>
        <Button variant="ghost" size="sm" class="h-6 px-1.5 text-[10px]" title="Expand data table" @click="openEditor()">
          <Maximize2 class="mr-1 h-3 w-3" />Expand
        </Button>
      </template>
      <ChartDataGrid
        compact
        max-height="300px"
        :data="spec.data"
        :columns="grid.columns"
        :rows="grid.rows"
        :can-undo="true"
        :can-redo="true"
        :labels-editable="labelsEditable"
        @update:data="onGridData"
        @color="setColor"
        @set-label="setLabelColumn"
        @toggle-column="toggleColumn"
        @undo="undo"
        @redo="redo"
      >
        <template #toolbar-start>
          <div class="flex w-full gap-1">
            <Button variant="outline" size="sm" class="h-7 flex-1 px-1.5 text-[10px]" @click="fileInput?.click()"><Upload class="mr-1 h-3 w-3" />CSV</Button>
            <Button variant="outline" size="sm" class="h-7 flex-1 px-1.5 text-[10px]" @click="pasteOpen = true"><ClipboardPaste class="mr-1 h-3 w-3" />Paste</Button>
            <Button variant="outline" size="sm" class="h-7 flex-1 px-1.5 text-[10px]" @click="clearValues"><Eraser class="mr-1 h-3 w-3" />Clear</Button>
          </div>
        </template>
      </ChartDataGrid>
      <input ref="fileInput" type="file" class="hidden" :accept="DATA_FILE_ACCEPT" @change="onFile" />
    </SettingsCard>

    <SettingsCard v-if="showLayout" title="Layout">
      <ChartDataSelection v-if="isTable" bare :spec="spec" @update:spec="(s) => apply(s)" />
      <ChartSettings layout-fields :spec="spec" @update:spec="apply" />
    </SettingsCard>
    <ChartDataSelection v-if="!isTable" :spec="spec" @update:spec="(s) => apply(s)" />
    <ChartSettings compact moved-to-layout :spec="spec" @update:spec="apply" />

    <div v-show="isActive" class="space-y-3">
      <!-- Keyed by chart: they read their initial values once, on creation. -->
      <ElementShadow :key="`shadow-${chartKey}`" :hasShadow="!!chart.shadow" />
      <ElementOpacity :key="`opacity-${chartKey}`" />
    </div>

    <ChartPasteDialog v-model:open="pasteOpen" @confirm="(data) => apply(replaceData(spec!, data))" />
  </div>
</template>

<script lang="ts" setup>
import { computed, onBeforeUnmount, ref, shallowRef, toRaw, watch } from 'vue'
import { storeToRefs } from 'pinia'
import { debounce } from 'lodash-es'
import { ChartColumnBig, ChevronDown, ClipboardPaste, Eraser, Maximize2, Upload } from 'lucide-vue-next'
import { useMainStore } from '@/store'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { toast } from '@/components/ui/toast'
import ElementPosition from '../Components/ElementPosition.vue'
import ElementOpacity from '../Components/ElementOpacity.vue'
import ElementShadow from '../Components/ElementShadow.vue'
import ChartDataGrid from '@/components/ChartEditor/ChartDataGrid.vue'
import ChartDataSelection from '@/components/ChartEditor/ChartDataSelection.vue'
import ChartSettings from '@/components/ChartEditor/ChartSettings.vue'
import ChartTypePicker from '@/components/ChartEditor/ChartTypePicker.vue'
import ChartPasteDialog from '@/components/ChartEditor/ChartPasteDialog.vue'
import SettingsCard from '@/components/ChartEditor/SettingsCard.vue'
import { DATA_FILE_ACCEPT, type GridEditMaps, applyGridEdit, readDataFile, replaceData } from '@/components/ChartEditor/gridEdits'
import { Chart } from '@/extension/chart'
import useChartEditor from '@/hooks/useChartEditor'
import useHistorySnapshot from '@/hooks/useHistorySnapshot'
import { commitChartChange, findChart } from '@/hooks/useChartElement'
import useCanvas from '@/views/Canvas/useCanvas'
import type { ChartData, ChartSpec } from '@/utils/chart/types'
import { CHART_KINDS, kindHas } from '@/utils/chart/kinds'
import { getPreset } from '@/utils/chart/presets'
import { switchChartPreset } from '@/utils/chart/create'
import { gridMeta } from '@/utils/chart/meta'

const { canvasObject } = storeToRefs(useMainStore())
const { openEdit } = useChartEditor()
const { undo, redo } = useHistorySnapshot()

// The chart is changed outside Vue; `version` invalidates the computed views.
const version = ref(0)
const bump = () => {
  version.value++
}
const chart = shallowRef<Chart | null>(null)

/** Undo / redo replace the chart object: follow the new one with the same id. */
const onRemoved = () => {
  const id = (chart.value as any)?.id
  setTimeout(() => {
    const next = findChart(id)
    if (next && next !== chart.value) subscribe(next)
  }, 0)
}

const subscribe = (next: Chart | null) => {
  if (next === chart.value) return
  chart.value?.off('chart:changed' as any, bump)
  chart.value?.off('removed', onRemoved)
  chart.value = next
  next?.on('chart:changed' as any, bump)
  next?.on('removed', onRemoved)
  bump()
}

// Keep the last chart while something else is selected: the panel stays alive.
watch(canvasObject, (obj) => {
  const raw = toRaw(obj)
  if (raw instanceof Chart) subscribe(raw)
}, { immediate: true })
onBeforeUnmount(() => subscribe(null))

const isActive = computed(() => !!chart.value && toRaw(canvasObject.value) === chart.value)
const chartKey = computed(() => (chart.value as any)?.id ?? '')
const spec = computed<ChartSpec | null>(() => (version.value, chart.value?.chart ?? null))
const grid = computed(() => (spec.value ? gridMeta(spec.value) : { columns: [], rows: [] }))
const presetName = computed(() => (spec.value ? getPreset(spec.value.preset).name : ''))
const labelsEditable = computed(() => !!spec.value && CHART_KINDS[spec.value.kind].shape === 'table')
const isTable = labelsEditable
/** The Layout card: table data, stacking and order. */
const showLayout = computed(() => !!spec.value && (isTable.value || kindHas(spec.value.kind, 'stack') || kindHas(spec.value.kind, 'sort')))

const typeOpen = ref(false)
const pasteOpen = ref(false)
const fileInput = ref<HTMLInputElement | null>(null)

// ─── Applying changes ───

const commitSoon = debounce(() => chart.value && commitChartChange(chart.value), 400)

/** Show the change on the canvas now; record it in history (batched while dragging). */
const apply = (next: ChartSpec, live = false) => {
  const target = chart.value
  if (!target) return
  target.setChart(next)
  const [canvas] = useCanvas()
  canvas?.requestRenderAll()
  if (live) {
    commitSoon()
  } else {
    commitSoon.cancel()
    commitChartChange(target)
  }
}

const onGridData = (data: ChartData, maps?: GridEditMaps) => spec.value && apply(applyGridEdit(spec.value, data, maps))

const setColor = (key: string, color: string) => {
  if (!spec.value) return
  apply({ ...spec.value, options: { ...spec.value.options, colors: { ...spec.value.options.colors, [key]: color } } }, true)
}

const setLabelColumn = (column: number) => {
  if (!spec.value) return
  apply({
    ...spec.value,
    selection: { ...spec.value.selection, labelColumn: column, excludedColumns: spec.value.selection.excludedColumns.filter((c) => c !== column) },
  })
}

const toggleColumn = (column: number) => {
  if (!spec.value) return
  const excluded = new Set(spec.value.selection.excludedColumns)
  if (excluded.has(column)) excluded.delete(column)
  else excluded.add(column)
  apply({ ...spec.value, selection: { ...spec.value.selection, excludedColumns: [...excluded].sort((a, b) => a - b) } })
}

const clearValues = () => {
  if (!spec.value) return
  apply(applyGridEdit(spec.value, { headers: [...spec.value.data.headers], rows: spec.value.data.rows.map((r) => r.map(() => '')) }))
}

const switchType = (presetId: string) => {
  if (!spec.value || !chart.value) return
  typeOpen.value = false
  apply(switchChartPreset(spec.value, presetId, chart.value.width * chart.value.scaleX))
}

const onFile = async (e: Event) => {
  const input = e.target as HTMLInputElement
  const file = input.files?.[0]
  input.value = ''
  if (!file || !spec.value) return
  try {
    const data = await readDataFile(file)
    apply(replaceData(spec.value, data))
    toast({ title: 'Data imported', description: `${data.rows.length} rows × ${data.headers.length} columns from ${file.name}` })
  } catch (err) {
    console.error('Chart data import failed:', err)
    toast({ title: 'Couldn’t read that file', description: 'Use a CSV or TSV text file.', variant: 'destructive' })
  }
}

const openEditor = () => {
  if (chart.value) openEdit(chart.value)
}

/** Keys typed in the panel must not reach canvas shortcuts (Delete would remove the chart). */
const stopUnlessEscape = (e: KeyboardEvent) => {
  const target = e.target as HTMLElement | null
  if (e.key !== 'Escape' && target && target.closest('input, textarea, [role="grid"], [contenteditable]')) e.stopPropagation()
}
</script>
