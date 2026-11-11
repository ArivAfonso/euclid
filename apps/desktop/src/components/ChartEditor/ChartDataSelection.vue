<template>
  <div class="text-xs" :class="layoutClass">
    <!-- The sidebar's Layout card: two compact rows instead of chip lists -->
    <div v-if="meta.shape === 'table' && bare && inPanel" class="space-y-2">
      <div class="grid grid-cols-2 gap-2">
        <PropField label="Labels" :icon="Tag">
          <PropSelect
            class="w-full"
            aria-label="Labels come from"
            :model-value="String(spec.selection.labelColumn)"
            :options="labelOptions"
            @update:model-value="(v) => setLabel(Number(v))"
          />
        </PropField>
        <PropField v-if="spec.kind !== 'parallel'" label="Series from" :icon="Layers">
          <div :class="SEGMENTED_CLASS" class="w-full" role="radiogroup" aria-label="Series are">
            <button
              v-for="option in SERIES_FROM"
              :key="option.label"
              type="button"
              role="radio"
              :aria-checked="spec.selection.seriesInRows === option.rows"
              :data-active="spec.selection.seriesInRows === option.rows || undefined"
              :class="SEGMENT_CLASS"
              @click="setSeriesInRows(option.rows)"
            >{{ option.label }}</button>
          </div>
        </PropField>
      </div>
      <div class="grid grid-cols-2 gap-2">
        <PropField label="Series" :icon="ChartColumn">
          <PickDropdown
            aria-label="Series shown"
            :items="seriesItems"
            @toggle="(i, on) => toggle(seriesInRows ? 'rows' : 'columns', i, on)"
            @all="(on) => setAll(seriesInRows ? 'rows' : 'columns', on)"
          />
        </PropField>
        <PropField label="Categories" :icon="ListChecks">
          <PickDropdown
            aria-label="Categories shown"
            :items="categoryItems"
            @toggle="(i, on) => toggle(categoryAxis, i, on)"
            @all="(on) => setAll(categoryAxis, on)"
          />
        </PropField>
      </div>
    </div>

    <template v-else-if="meta.shape === 'table'">
      <Block :bare="bare" :title="bare ? '' : 'Layout'">
        <!-- The sidebar's fields: a filled dropdown and a segmented toggle -->
        <template v-if="inPanel">
          <PropField label="Labels" :icon="Tag">
            <PropSelect
              class="w-full"
              aria-label="Labels come from"
              :model-value="String(spec.selection.labelColumn)"
              :options="labelOptions"
              @update:model-value="(v) => setLabel(Number(v))"
            />
          </PropField>
          <PropField v-if="spec.kind !== 'parallel'" label="Series from" :icon="Layers">
            <div :class="SEGMENTED_CLASS" class="w-full" role="radiogroup" aria-label="Series are">
              <button
                v-for="option in SERIES_FROM"
                :key="option.label"
                type="button"
                role="radio"
                :aria-checked="spec.selection.seriesInRows === option.rows"
                :data-active="spec.selection.seriesInRows === option.rows || undefined"
                :class="SEGMENT_CLASS"
                @click="setSeriesInRows(option.rows)"
              >{{ option.label }}</button>
            </div>
          </PropField>
        </template>
        <template v-else>
        <div class="space-y-1">
          <Label class="flex items-center gap-1 text-[10px] text-muted-foreground"><Tag class="h-2.5 w-2.5" />Labels come from</Label>
          <Select :model-value="String(spec.selection.labelColumn)" @update:model-value="(v) => setLabel(Number(v))">
            <SelectTrigger class="h-7 text-[11px] border border-input hover:bg-accent"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem v-for="col in columnOptions" :key="col.index" :value="String(col.index)" class="text-xs py-1">{{ col.label }}</SelectItem>
              <SelectItem value="-1" class="text-xs py-1">None (number the rows)</SelectItem>
            </SelectContent>
          </Select>
        </div>
        <div v-if="spec.kind !== 'parallel'" class="space-y-1">
          <Label class="flex items-center gap-1 text-[10px] text-muted-foreground"><Layers class="h-2.5 w-2.5" />Series are</Label>
          <ToggleGroup
            type="single"
            variant="outline"
            class="grid grid-cols-2 gap-1"
            :model-value="spec.selection.seriesInRows ? 'rows' : 'columns'"
            @update:model-value="(v) => v && setSelection({ seriesInRows: v === 'rows', excludedRows: [], excludedColumns: [] })"
          >
            <ToggleGroupItem value="columns" class="h-7 text-[11px]"><Columns3 class="mr-1 h-3 w-3" />Columns</ToggleGroupItem>
            <ToggleGroupItem value="rows" class="h-7 text-[11px]"><Rows3 class="mr-1 h-3 w-3" />Rows</ToggleGroupItem>
          </ToggleGroup>
        </div>
        </template>
      </Block>

      <Block :bare="bare" :icon="ChartColumn" :title="seriesInRows ? 'Series (rows)' : 'Series (columns)'">
        <template #action>
          <span class="font-mono text-[10px] tabular-nums text-prop-label">{{ seriesItems.filter((s) => s.included).length }}/{{ seriesItems.length }}</span>
        </template>
        <p v-if="!seriesItems.length" :class="HINT_CLASS">No numeric {{ seriesInRows ? 'rows' : 'columns' }} yet. Type numbers into the grid.</p>
        <ChipList v-else :items="seriesItems" @toggle="(i, on) => toggle(seriesInRows ? 'rows' : 'columns', i, on)" />
      </Block>

      <Block :bare="bare" :icon="ListChecks" :title="seriesInRows ? 'Categories (columns)' : 'Categories (rows)'">
        <template #action>
          <div class="flex gap-0.5">
            <button type="button" :class="ICON_BUTTON_CLASS" class="px-1.5" @click="setAll(categoryAxis, true)">All</button>
            <button type="button" :class="ICON_BUTTON_CLASS" class="px-1.5" @click="setAll(categoryAxis, false)">None</button>
          </div>
        </template>
        <ChipList :items="categoryItems" @toggle="(i, on) => toggle(categoryAxis, i, on)" />
      </Block>
    </template>

    <template v-else>
      <SettingsCard title="Columns">
        <ChipList :items="columnChips" @toggle="(i, on) => toggle('columns', i, on)" />
      </SettingsCard>
      <SettingsCard title="Rows">
        <template #action>
          <div class="flex gap-0.5">
            <button type="button" :class="ICON_BUTTON_CLASS" class="px-1.5" @click="setAll('rows', true)">All</button>
            <button type="button" :class="ICON_BUTTON_CLASS" class="px-1.5" @click="setAll('rows', false)">None</button>
          </div>
        </template>
        <ChipList :items="rowChips" @toggle="(i, on) => toggle('rows', i, on)" />
      </SettingsCard>
    </template>
  </div>
</template>

<script lang="ts" setup>
import { computed, defineComponent, h, type Component, type PropType } from 'vue'
import { ChartColumn, Columns3, Layers, ListChecks, Rows3, Tag } from 'lucide-vue-next'
import { Label } from '@/components/ui/label'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group'
import SettingsCard from './SettingsCard.vue'
import { HINT_CLASS, ICON_BUTTON_CLASS, PropField, PropSelect, SEGMENTED_CLASS, SEGMENT_CLASS, useCompactPanel } from '@/components/PropertyPanel'
import PickDropdown from './PickDropdown.vue'
import ChipList from './ChipList.vue'
import type { ChartDataSelection, ChartSpec } from '@/utils/chart/types'
import { CHART_KINDS } from '@/utils/chart/kinds'
import { columnCount, columnLetter, filledRows, valueColumns } from '@/utils/chart/data'
import { gridMeta } from '@/utils/chart/meta'

const props = defineProps<{
  spec: ChartSpec
  /** Lay the cards out side by side (wide editor area). */
  wide?: boolean
  /** The table blocks without cards of their own, for a card that holds other settings. */
  bare?: boolean
}>()
const emit = defineEmits<{ 'update:spec': [spec: ChartSpec] }>()

/** A card of its own or, when `bare`, a block with a small heading inside another card. */
const Block = defineComponent({
  props: {
    bare: { type: Boolean, default: false },
    title: { type: String, default: '' },
    icon: { type: [Object, Function] as PropType<Component>, default: undefined },
  },
  setup(p, { slots }) {
    return () => {
      if (!p.bare) {
        const cardSlots: Record<string, unknown> = { default: slots.default }
        if (slots.action) cardSlots.action = slots.action
        return h(SettingsCard, { title: p.title }, cardSlots)
      }
      return h('div', { class: 'space-y-2.5' }, [
        p.title || slots.action
          ? h('div', { class: 'flex items-center justify-between gap-2' }, [
              // The same label as the other fields ("Stacking"): icon and text.
              p.title
                ? h(Label, { class: 'flex items-center gap-1 text-[10px] text-muted-foreground' }, () => [
                    p.icon ? h(p.icon, { class: 'h-2.5 w-2.5 shrink-0' }) : null,
                    p.title,
                  ])
                : h('span'),
              slots.action?.(),
            ])
          : null,
        slots.default?.(),
      ])
    }
  },
})

const meta = computed(() => CHART_KINDS[props.spec.kind])
const seriesInRows = computed(() => props.spec.kind === 'parallel' || props.spec.selection.seriesInRows)
const grid = computed(() => gridMeta(props.spec))
const usedRows = computed(() => filledRows(props.spec.data))

const headerName = (c: number) => props.spec.data.headers[c]?.trim() || `Column ${columnLetter(c)}`
const rowName = (r: number) => {
  const label = props.spec.selection.labelColumn
  return (label >= 0 ? props.spec.data.rows[r]?.[label]?.trim() : '') || `Row ${r + 1}`
}
const rowSummary = (r: number) => props.spec.data.rows[r]?.filter((v) => v.trim()).slice(0, 3).join(' · ') || `Row ${r + 1}`

const columnOptions = computed(() =>
  Array.from({ length: columnCount(props.spec.data) }, (_, c) => ({ index: c, label: `${columnLetter(c)} · ${headerName(c)}` })),
)

const allColumns = computed(() =>
  Array.from({ length: columnCount(props.spec.data) }, (_, c) => ({
    index: c,
    label: `${columnLetter(c)} · ${headerName(c)}`,
    excluded: props.spec.selection.excludedColumns.includes(c),
    role: grid.value.columns[c]?.role ?? null,
  })),
)

const numericColumns = computed(() => valueColumns(props.spec.data, props.spec.selection))

const seriesItems = computed(() => {
  if (seriesInRows.value) {
    return usedRows.value.map((r) => ({
      index: r,
      label: rowName(r),
      included: !props.spec.selection.excludedRows.includes(r),
      color: grid.value.rows[r]?.color ?? null,
      role: null as string | null,
    }))
  }
  return numericColumns.value.map((c) => ({
    index: c,
    label: headerName(c),
    included: !props.spec.selection.excludedColumns.includes(c),
    color: grid.value.columns[c]?.color ?? null,
    role: grid.value.columns[c]?.role ?? null,
  }))
})

const columnChips = computed(() =>
  allColumns.value.map((col) => ({ index: col.index, label: col.label, included: !col.excluded, role: col.role })),
)

const rowChips = computed(() =>
  usedRows.value.map((r) => ({ index: r, label: rowSummary(r), included: !props.spec.selection.excludedRows.includes(r) })),
)

const categoryAxis = computed<'rows' | 'columns'>(() => (seriesInRows.value ? 'columns' : 'rows'))

const categoryItems = computed(() => {
  if (seriesInRows.value) {
    return numericColumns.value.map((c) => ({
      index: c,
      label: headerName(c),
      included: !props.spec.selection.excludedColumns.includes(c),
      color: grid.value.columns[c]?.color ?? null,
    }))
  }
  return usedRows.value.map((r) => ({
    index: r,
    label: rowName(r),
    included: !props.spec.selection.excludedRows.includes(r),
    color: grid.value.rows[r]?.color ?? null,
  }))
})

const setSelection = (patch: Partial<ChartDataSelection>) =>
  emit('update:spec', { ...props.spec, selection: { ...props.spec.selection, ...patch } })

/** "Labels" options: every column, or none (the rows are numbered) */
const labelOptions = computed(() => [
  ...columnOptions.value.map((col) => ({ value: String(col.index), label: col.label })),
  { value: '-1', label: 'None (number the rows)' },
])

const SERIES_FROM = [
  { rows: false, label: 'Columns' },
  { rows: true, label: 'Rows' },
]

const setSeriesInRows = (rows: boolean) => {
  if (props.spec.selection.seriesInRows === rows) return
  setSelection({ seriesInRows: rows, excludedRows: [], excludedColumns: [] })
}

const setLabel = (column: number) =>
  setSelection({ labelColumn: column, excludedColumns: props.spec.selection.excludedColumns.filter((c) => c !== column) })

const toggle = (axis: 'rows' | 'columns', index: number, include: boolean) => {
  const key = axis === 'rows' ? 'excludedRows' : 'excludedColumns'
  const current = new Set(props.spec.selection[key])
  if (include) current.delete(index)
  else current.add(index)
  setSelection({ [key]: [...current].sort((a, b) => a - b) })
}

const setAll = (axis: 'rows' | 'columns', include: boolean) => {
  const key = axis === 'rows' ? 'excludedRows' : 'excludedColumns'
  const indexes = axis === 'rows' ? usedRows.value : numericColumns.value
  const others = props.spec.selection[key].filter((i) => !indexes.includes(i))
  setSelection({ [key]: include ? others : [...others, ...indexes].sort((a, b) => a - b) })
}

// Flat sections in the right sidebar sit flush, without gaps between them
const inPanel = useCompactPanel()

/**
 * Wide (the editor modal): the cards side by side. Flat sections sit flush in
 * one row there, a hairline between them, like the sidebar's sections.
 */
const layoutClass = computed(() => {
  if (props.wide && inPanel) return 'grid auto-cols-fr grid-flow-col divide-x divide-prop-divider'
  if (props.wide) return 'grid grid-cols-[repeat(auto-fit,minmax(240px,1fr))] items-start gap-3'
  return inPanel ? '' : 'space-y-3'
})
</script>
