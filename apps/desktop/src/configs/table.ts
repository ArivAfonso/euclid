import type { Table, CellPosition } from '@/extension/table'

export interface TablePreset {
  id: string
  name: string
  cellFill: string
  cellStroke: string
  strokeWidth: number
  textFill: string
  /** Styling of the first row. */
  header?: { fill: string; textFill: string; bold: boolean }
  /** Fill of every other body row. */
  stripe?: string
}

export const TablePresets: TablePreset[] = [
  {
    id: 'plain',
    name: 'Plain',
    cellFill: '#ffffff',
    cellStroke: '#d4d4d8',
    strokeWidth: 1,
    textFill: '#18181b',
  },
  {
    id: 'header',
    name: 'Header',
    cellFill: '#ffffff',
    cellStroke: '#d4d4d8',
    strokeWidth: 1,
    textFill: '#18181b',
    header: { fill: '#18181b', textFill: '#ffffff', bold: true },
  },
  {
    id: 'striped',
    name: 'Striped',
    cellFill: '#ffffff',
    cellStroke: '#e4e4e7',
    strokeWidth: 1,
    textFill: '#27272a',
    header: { fill: '#f4f4f5', textFill: '#18181b', bold: true },
    stripe: '#fafafa',
  },
  {
    id: 'ocean',
    name: 'Ocean',
    cellFill: '#ffffff',
    cellStroke: '#bfdbfe',
    strokeWidth: 1,
    textFill: '#1e3a8a',
    header: { fill: '#2563eb', textFill: '#ffffff', bold: true },
    stripe: '#eff6ff',
  },
  {
    id: 'forest',
    name: 'Forest',
    cellFill: '#ffffff',
    cellStroke: '#bbf7d0',
    strokeWidth: 1,
    textFill: '#14532d',
    header: { fill: '#16a34a', textFill: '#ffffff', bold: true },
    stripe: '#f0fdf4',
  },
  {
    id: 'sunset',
    name: 'Sunset',
    cellFill: '#ffffff',
    cellStroke: '#fed7aa',
    strokeWidth: 1,
    textFill: '#7c2d12',
    header: { fill: '#ea580c', textFill: '#ffffff', bold: true },
    stripe: '#fff7ed',
  },
  {
    id: 'minimal',
    name: 'Minimal',
    cellFill: '#ffffff',
    cellStroke: '#ffffff',
    strokeWidth: 1,
    textFill: '#3f3f46',
    header: { fill: '#ffffff', textFill: '#18181b', bold: true },
    stripe: '#f4f4f5',
  },
  {
    id: 'dark',
    name: 'Dark',
    cellFill: '#27272a',
    cellStroke: '#3f3f46',
    strokeWidth: 1,
    textFill: '#fafafa',
    header: { fill: '#09090b', textFill: '#fafafa', bold: true },
    stripe: '#303033',
  },
]

export const DefaultTablePreset = TablePresets[1]

export const getTablePreset = (id?: string) => TablePresets.find((p) => p.id === id) ?? DefaultTablePreset

/** Restyle the whole table with a preset (fills, borders, header and stripes). */
export const applyTablePreset = (table: Table, preset: TablePreset) => {
  table.cellFill = preset.cellFill
  table.cellStroke = preset.cellStroke
  table.resetCustomColors()
  if (table.cellStrokeWidth !== preset.strokeWidth) table.updateBorderWidth(preset.strokeWidth)

  const all: CellPosition[] = []
  const header: CellPosition[] = []
  const stripes: CellPosition[] = []
  for (let r = 0; r < table.rows; r++) {
    for (let c = 0; c < table.cols; c++) {
      const cell = table.getCell(r, c)
      if (!cell || cell._isMerged) continue
      const pos = { row: r, col: c }
      all.push(pos)
      if (preset.header && r === 0) header.push(pos)
      else if (preset.stripe && (r - (preset.header ? 1 : 0)) % 2 === 1) stripes.push(pos)
    }
  }

  table.setCellStyle(all, { textFill: preset.textFill, fontWeight: 'normal' })
  if (preset.header && header.length) {
    table.setCellStyle(header, {
      fill: preset.header.fill,
      textFill: preset.header.textFill,
      fontWeight: preset.header.bold ? 'bold' : 'normal',
    })
  }
  if (preset.stripe && stripes.length) table.setCellStyle(stripes, { fill: preset.stripe })
}

/** Spreadsheet-style column label: 0 → A, 25 → Z, 26 → AA. */
export const columnLabel = (col: number) => {
  let label = ''
  let n = col + 1
  while (n > 0) {
    const rem = (n - 1) % 26
    label = String.fromCharCode(65 + rem) + label
    n = Math.floor((n - 1) / 26)
  }
  return label
}

export const cellLabel = (row: number, col: number) => `${columnLabel(col)}${row + 1}`
