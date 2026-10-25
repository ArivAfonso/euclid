<template>
  <div class="text-xs" :class="wide ? 'grid grid-cols-[repeat(auto-fit,minmax(240px,1fr))] items-start gap-3' : 'space-y-3'">
    <template v-if="meta.shape === 'table'">
      <Block :bare="bare" :title="bare ? '' : 'Layout'">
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
      </Block>

      <Block :bare="bare" :icon="ChartColumn" :title="seriesInRows ? 'Series (rows)' : 'Series (columns)'">
        <template #action>
          <span class="text-[10px] font-mono text-muted-foreground">{{ seriesItems.filter((s) => s.included).length }}/{{ seriesItems.length }}</span>
        </template>
        <p v-if="!seriesItems.length" class="text-[10px] text-muted-foreground">No numeric {{ seriesInRows ? 'rows' : 'columns' }} yet. Type numbers into the grid.</p>
        <ChipList v-else :items="seriesItems" @toggle="(i, on) => toggle(seriesInRows ? 'rows' : 'columns', i, on)" />
      </Block>

      <Block :bare="bare" :icon="ListChecks" :title="seriesInRows ? 'Categories (columns)' : 'Categories (rows)'">
        <template #action>
          <div class="flex gap-1">
            <Button variant="ghost" size="sm" class="h-6 px-1.5 text-[10px]" @click="setAll(categoryAxis, true)">All</Button>
            <Button variant="ghost" size="sm" class="h-6 px-1.5 text-[10px]" @click="setAll(categoryAxis, false)">None</Button>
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
          <div class="flex gap-1">
            <Button variant="ghost" size="sm" class="h-6 px-1.5 text-[10px]" @click="setAll('rows', true)">All</Button>
            <Button variant="ghost" size="sm" class="h-6 px-1.5 text-[10px]" @click="setAll('rows', false)">None</Button>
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
import { Button } from '@/components/ui/button'
import { Label } from '@/components/ui/label'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group'
import SettingsCard from './SettingsCard.vue'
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
</script>
