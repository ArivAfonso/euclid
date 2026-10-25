import type { ChartSpec, ColumnType } from './types'
import { buildDataset, columnCount, columnType, textColumns, usedNumberColumns, valueColumns } from './data'
import { CHART_KINDS, roleFor, textRoleFor } from './kinds'
import { effectiveSpec } from './option'

export interface GridColumnMeta {
  type: ColumnType
  isLabel: boolean
  excluded: boolean
  /** What the column feeds: "X", "Value", "From", "Level 1" … or null for a plain series. */
  role: string | null
  /** Swatch shown in the header (series color). */
  color: string | null
  /** Key in `options.colors` that recolors this column's entity. */
  colorKey: string | null
}

export interface GridRowMeta {
  excluded: boolean
  color: string | null
  colorKey: string | null
}

/** Per-column / per-row annotations for the data grid. */
export const gridMeta = (spec: ChartSpec): { columns: GridColumnMeta[]; rows: GridRowMeta[] } => {
  const eff = effectiveSpec(spec)
  const meta = CHART_KINDS[eff.kind]
  const { data, selection } = eff
  const width = columnCount(data)
  const excludedCols = new Set(selection.excludedColumns)
  const excludedRows = new Set(selection.excludedRows)
  const columns: GridColumnMeta[] = Array.from({ length: width }, (_, c) => ({
    type: columnType(data, c),
    isLabel: meta.shape === 'table' && c === selection.labelColumn,
    excluded: excludedCols.has(c),
    role: null,
    color: null,
    colorKey: null,
  }))
  const rows: GridRowMeta[] = data.rows.map((_, r) => ({ excluded: excludedRows.has(r), color: null, colorKey: null }))

  if (meta.shape === 'table') {
    if (meta.roles) {
      const used = valueColumns(data, selection).filter((c) => !excludedCols.has(c))
      used.forEach((c, i) => {
        columns[c].role = roleFor(eff.kind, i)
      })
    }
    if (meta.colorBy !== 'none') {
      const ds = buildDataset(eff, { colorByCategory: meta.colorBy === 'category' })
      const inRows = eff.selection.seriesInRows
      const mark = (source: number, color: string, key: string, onRows: boolean) => {
        const target = onRows ? rows[source] : columns[source]
        if (target) {
          target.color = color
          target.colorKey = key
        }
      }
      if (meta.colorBy === 'series') ds.series.forEach((s) => mark(s.source, s.color, s.key, inRows))
      else ds.categories.forEach((cat) => mark(cat.source, cat.color, cat.label, !inRows))
    }
  } else {
    textColumns(data, selection).forEach((c, i) => {
      columns[c].role = textRoleFor(eff.kind, i)
    })
    usedNumberColumns(data, selection).forEach((c, i) => {
      columns[c].role = i === 0 ? 'Value' : 'Unused'
    })
  }
  return { columns, rows }
}
