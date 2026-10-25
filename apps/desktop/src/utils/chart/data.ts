import type {
  ChartCategory,
  ChartData,
  ChartDataSelection,
  ChartDataset,
  ChartSeries,
  ChartSpec,
  ColumnType,
} from './types'
import { paletteColor } from './palettes'

export const MAX_ROWS = 5000
export const MAX_COLS = 60

// ─── Numbers ───

const CURRENCY = /(US\$|R\$|CA\$|A\$|HK\$|CHF|USD|EUR|GBP|JPY|INR|[$€£¥₹₩₽₺₪฿₫₴₦₱])/gi
const UNIT_MULTIPLIER: Record<string, number> = { k: 1e3, m: 1e6, b: 1e9, t: 1e12 }

/**
 * Read a number the way people type it in a spreadsheet: "1,234.5", "$12k",
 * "45%", "(300)", "1.234,56", "−7". Returns null for anything else.
 */
export const parseNumber = (raw: unknown): number | null => {
  if (typeof raw === 'number') return Number.isFinite(raw) ? raw : null
  if (typeof raw !== 'string') return null
  let s = raw.trim()
  if (!s) return null
  let negative = false
  if (s.startsWith('(') && s.endsWith(')')) {
    negative = true
    s = s.slice(1, -1).trim()
  }
  s = s
    .replace(/[−‒–—]/g, '-')
    .replace(CURRENCY, '')
    .replace(/[\s  ']/g, '')
  if (s.startsWith('+')) s = s.slice(1)
  if (s.startsWith('-')) {
    negative = !negative
    s = s.slice(1)
  }
  if (s.endsWith('%')) s = s.slice(0, -1)
  let multiplier = 1
  const unit = /^(.*\d)([kmbt])$/i.exec(s)
  if (unit) {
    multiplier = UNIT_MULTIPLIER[unit[2].toLowerCase()]
    s = unit[1]
  }
  if (!s) return null

  const hasComma = s.includes(',')
  const hasDot = s.includes('.')
  if (hasComma && hasDot) {
    // Whichever separator comes last is the decimal point.
    s = s.lastIndexOf(',') > s.lastIndexOf('.') ? s.replace(/\./g, '').replace(',', '.') : s.replace(/,/g, '')
  } else if (hasComma) {
    if (/^\d{1,3}(,\d{3})+$/.test(s) || /^\d{1,2}(,\d{2})+,\d{3}$/.test(s)) s = s.replace(/,/g, '')
    else if (/^\d*,\d+$/.test(s)) s = s.replace(',', '.')
    else return null
  } else if (hasDot && /^\d{1,3}(\.\d{3}){2,}$/.test(s)) {
    s = s.replace(/\./g, '')
  }
  if (!/^(\d+\.?\d*|\.\d+)(e[+-]?\d+)?$/i.test(s)) return null
  const n = Number(s) * multiplier
  if (!Number.isFinite(n)) return null
  return negative ? -n : n
}

export const isNumeric = (raw: string): boolean => parseNumber(raw) !== null

// ─── Delimited text (CSV / TSV) ───

const DELIMITERS = ['\t', ';', ',', '|']

/** Guess the delimiter from the first lines, ignoring quoted text. */
export const detectDelimiter = (text: string): string => {
  const lines = text.split(/\r\n|\n|\r/).filter((l) => l.trim()).slice(0, 20)
  if (!lines.length) return ','
  let best = ','
  let bestScore = 0
  for (const delimiter of DELIMITERS) {
    const counts = lines.map((line) => {
      let count = 0
      let quoted = false
      for (const ch of line) {
        if (ch === '"') quoted = !quoted
        else if (!quoted && ch === delimiter) count++
      }
      return count
    })
    const min = Math.min(...counts)
    if (min === 0) continue
    const consistent = counts.filter((c) => c === counts[0]).length / counts.length
    const score = min * consistent + (delimiter === '\t' ? 0.5 : 0)
    if (score > bestScore) {
      best = delimiter
      bestScore = score
    }
  }
  return best
}

/** RFC 4180 parser: quoted fields, escaped quotes, newlines inside quotes. */
export const parseDelimited = (input: string, delimiter?: string): string[][] => {
  const text = input.replace(/^﻿/, '')
  if (!text.trim()) return []
  const sep = delimiter ?? detectDelimiter(text)
  const rows: string[][] = []
  let row: string[] = []
  let field = ''
  let quoted = false
  let i = 0
  while (i < text.length) {
    const ch = text[i]
    if (quoted) {
      if (ch === '"') {
        if (text[i + 1] === '"') {
          field += '"'
          i += 2
          continue
        }
        quoted = false
        i++
        continue
      }
      field += ch
      i++
      continue
    }
    if (ch === '"' && field.trim() === '') {
      quoted = true
      field = ''
      i++
      continue
    }
    if (ch === sep) {
      row.push(field)
      field = ''
      i++
      continue
    }
    if (ch === '\r' || ch === '\n') {
      row.push(field)
      rows.push(row)
      row = []
      field = ''
      i += ch === '\r' && text[i + 1] === '\n' ? 2 : 1
      continue
    }
    field += ch
    i++
  }
  if (field !== '' || row.length) {
    row.push(field)
    rows.push(row)
  }
  return rows.map((r) => r.map((cell) => cell.trim()))
}

const escapeField = (value: string, delimiter: string) =>
  /["\r\n]/.test(value) || value.includes(delimiter) ? `"${value.replace(/"/g, '""')}"` : value

export const toDelimited = (matrix: string[][], delimiter = ','): string =>
  matrix.map((row) => row.map((v) => escapeField(v ?? '', delimiter)).join(delimiter)).join('\n')

export const dataToCSV = (data: ChartData): string => toDelimited([data.headers, ...data.rows], ',')

/** A first row of labels over numeric columns reads as a header. */
export const looksLikeHeader = (matrix: string[][]): boolean => {
  if (matrix.length < 2) return false
  const first = matrix[0]
  if (!first.some((v) => v.trim())) return false
  // A number in the first row means it is data ("Jan, 10"); numeric headers
  // such as years are opted into from the import options.
  return !first.some((v) => v.trim() && isNumeric(v))
}

/** Turn a pasted / imported matrix into chart data. */
export const matrixToData = (matrix: string[][], headerRow: boolean | 'auto' = 'auto'): ChartData => {
  const cleaned = trimMatrix(matrix)
  if (!cleaned.length) return { headers: ['Label', 'Series 1'], rows: [['', '']] }
  const useHeader = headerRow === 'auto' ? looksLikeHeader(cleaned) : headerRow
  const width = Math.min(MAX_COLS, Math.max(...cleaned.map((r) => r.length)))
  const pad = (r: string[]) => Array.from({ length: width }, (_, c) => r[c] ?? '')
  const headers = useHeader
    ? pad(cleaned[0])
    : Array.from({ length: width }, (_, c) => (c === 0 ? 'Label' : `Series ${c}`))
  const body = (useHeader ? cleaned.slice(1) : cleaned).slice(0, MAX_ROWS).map(pad)
  return { headers, rows: body.length ? body : [pad([])] }
}

/** Drop fully empty trailing rows / columns. */
export const trimMatrix = (matrix: string[][]): string[][] => {
  const rows = matrix.map((r) => r.map((v) => (v ?? '').toString()))
  while (rows.length && rows[rows.length - 1].every((v) => !v.trim())) rows.pop()
  let width = Math.max(0, ...rows.map((r) => r.length))
  while (width > 0 && rows.every((r) => !(r[width - 1] ?? '').trim())) width--
  return rows.map((r) => r.slice(0, width))
}

// ─── Columns ───

export const columnCount = (data: ChartData): number =>
  Math.max(data.headers.length, ...data.rows.map((r) => r.length), 0)

export const cell = (data: ChartData, row: number, col: number): string =>
  row < 0 ? data.headers[col] ?? '' : data.rows[row]?.[col] ?? ''

export const isEmptyRow = (row: string[] | undefined): boolean => !row || row.every((v) => !(v ?? '').trim())

/** A column is numeric when most of its filled cells are numbers. */
export const columnType = (data: ChartData, col: number): ColumnType => {
  let filled = 0
  let numeric = 0
  for (const row of data.rows) {
    const value = (row[col] ?? '').trim()
    if (!value) continue
    filled++
    if (isNumeric(value)) numeric++
  }
  if (!filled) return 'empty'
  return numeric / filled >= 0.5 ? 'number' : 'text'
}

/** Cells that should be numbers but aren't (shown as errors in the grid). */
export const isInvalidNumberCell = (data: ChartData, row: number, col: number, types: ColumnType[]): boolean => {
  if (types[col] !== 'number') return false
  const value = (data.rows[row]?.[col] ?? '').trim()
  return !!value && !isNumeric(value)
}

/** Columns that can hold series values. */
export const valueColumns = (data: ChartData, selection: ChartDataSelection): number[] => {
  const width = columnCount(data)
  const out: number[] = []
  for (let c = 0; c < width; c++) {
    if (c === selection.labelColumn) continue
    if (columnType(data, c) === 'number') out.push(c)
  }
  return out
}

/** Text columns in use, in order (levels / From-To for hierarchy and flow charts). */
export const textColumns = (data: ChartData, selection: ChartDataSelection): number[] => {
  const width = columnCount(data)
  const excluded = new Set(selection.excludedColumns)
  const out: number[] = []
  for (let c = 0; c < width; c++) {
    if (!excluded.has(c) && columnType(data, c) === 'text') out.push(c)
  }
  return out
}

/** Numeric columns in use (any column, label or not). */
export const usedNumberColumns = (data: ChartData, selection: ChartDataSelection): number[] => {
  const width = columnCount(data)
  const excluded = new Set(selection.excludedColumns)
  const out: number[] = []
  for (let c = 0; c < width; c++) {
    if (!excluded.has(c) && columnType(data, c) === 'number') out.push(c)
  }
  return out
}

/** Rows that hold anything. */
export const filledRows = (data: ChartData): number[] =>
  data.rows.map((_, i) => i).filter((i) => !isEmptyRow(data.rows[i]))

const columnLetter = (index: number): string => {
  let n = index
  let s = ''
  do {
    s = String.fromCharCode(65 + (n % 26)) + s
    n = Math.floor(n / 26) - 1
  } while (n >= 0)
  return s
}
export { columnLetter }

// ─── Dataset ───

export interface DatasetOptions {
  /** Color per category (pie, funnel …) instead of per series. */
  colorByCategory?: boolean
}

const uniqueName = (name: string, seen: Map<string, number>): string => {
  const count = seen.get(name) ?? 0
  seen.set(name, count + 1)
  return count ? `${name} (${count + 1})` : name
}

/**
 * Resolve the grid + selection into categories and series. Colors are tied to
 * the entity's position in the full data, so hiding one series never
 * repaints the others.
 */
export const buildDataset = (spec: ChartSpec, opts: DatasetOptions = {}): ChartDataset => {
  const { data, selection, options } = spec
  const label = selection.labelColumn
  const valueCols = valueColumns(data, selection)
  const rows = filledRows(data)
  const excludedCols = new Set(selection.excludedColumns)
  const excludedRows = new Set(selection.excludedRows)
  const color = (name: string, index: number) => options.colors?.[name] || paletteColor(options.palette, index)

  const rowLabel = (r: number) => {
    const text = label >= 0 ? (data.rows[r]?.[label] ?? '').trim() : ''
    return text || `${label >= 0 ? 'Row ' : ''}${r + 1}`
  }
  const colLabel = (c: number) => (data.headers[c] ?? '').trim() || `Series ${valueCols.indexOf(c) + 1}`

  let categories: ChartCategory[]
  let series: ChartSeries[]
  const seenSeries = new Map<string, number>()

  if (!selection.seriesInRows) {
    const usedRows = rows.filter((r) => !excludedRows.has(r))
    categories = usedRows.map((r) => {
      const name = rowLabel(r)
      return { label: name, source: r, color: color(name, rows.indexOf(r)) }
    })
    series = valueCols
      .filter((c) => !excludedCols.has(c))
      .map((c) => {
        const name = uniqueName(colLabel(c), seenSeries)
        return {
          key: name,
          name,
          source: c,
          color: color(name, valueCols.indexOf(c)),
          values: usedRows.map((r) => parseNumber(data.rows[r]?.[c] ?? '')),
        }
      })
  } else {
    const usedCols = valueCols.filter((c) => !excludedCols.has(c))
    categories = usedCols.map((c) => {
      const name = colLabel(c)
      return { label: name, source: c, color: color(name, valueCols.indexOf(c)) }
    })
    series = rows
      .filter((r) => !excludedRows.has(r))
      .map((r) => {
        const name = uniqueName(rowLabel(r), seenSeries)
        return {
          key: name,
          name,
          source: r,
          color: color(name, rows.indexOf(r)),
          values: usedCols.map((c) => parseNumber(data.rows[r]?.[c] ?? '')),
        }
      })
  }

  if (!opts.colorByCategory) {
    // Category colors only matter for pie-like charts; keep them on the series palette otherwise.
    categories = categories.map((cat, i) => ({ ...cat, color: options.colors?.[cat.label] || paletteColor(options.palette, i) }))
  }

  if (options.sort !== 'none' && categories.length > 1) {
    const total = (i: number) => series.reduce((sum, s) => sum + (s.values[i] ?? 0), 0)
    const order = categories.map((_, i) => i)
    order.sort((a, b) => (options.sort === 'asc' ? total(a) - total(b) : total(b) - total(a)))
    categories = order.map((i) => categories[i])
    series = series.map((s) => ({ ...s, values: order.map((i) => s.values[i]) }))
  }

  return { categories, series }
}

// ─── Grid edits (pure; each returns new data) ───

export const cloneData = (data: ChartData): ChartData => ({
  headers: [...data.headers],
  rows: data.rows.map((r) => [...r]),
})

/** Make every row as wide as the widest row / header. */
export const normalizeData = (data: ChartData | undefined | null): ChartData => {
  const headers = Array.isArray(data?.headers) ? data!.headers.map((h) => `${h ?? ''}`) : []
  const rows = Array.isArray(data?.rows) ? data!.rows.map((r) => (Array.isArray(r) ? r.map((v) => `${v ?? ''}`) : [])) : []
  const width = Math.max(1, headers.length, ...rows.map((r) => r.length))
  return {
    headers: Array.from({ length: width }, (_, c) => headers[c] ?? ''),
    rows: (rows.length ? rows : [[]]).map((r) => Array.from({ length: width }, (_, c) => r[c] ?? '')),
  }
}

export const ensureSize = (data: ChartData, rowCount: number, colCount: number): ChartData => {
  const width = Math.min(MAX_COLS, Math.max(columnCount(data), colCount))
  const height = Math.min(MAX_ROWS, Math.max(data.rows.length, rowCount))
  return {
    headers: Array.from({ length: width }, (_, c) => data.headers[c] ?? ''),
    rows: Array.from({ length: height }, (_, r) => Array.from({ length: width }, (_, c) => data.rows[r]?.[c] ?? '')),
  }
}

export const setCell = (data: ChartData, row: number, col: number, value: string): ChartData => {
  const next = ensureSize(data, row + 1, col + 1)
  if (row < 0) next.headers[col] = value
  else next.rows[row][col] = value
  return next
}

/** Write a block of values starting at (row, col); row -1 starts in the header. */
export const pasteMatrix = (data: ChartData, row: number, col: number, matrix: string[][]): ChartData => {
  if (!matrix.length) return data
  const width = Math.max(...matrix.map((r) => r.length))
  const bodyRows = row < 0 ? matrix.length - 1 : row + matrix.length
  let next = ensureSize(data, bodyRows, col + width)
  next = cloneData(next)
  matrix.forEach((values, i) => {
    values.forEach((value, j) => {
      const c = col + j
      if (c >= next.headers.length) return
      const r = row + i
      if (r < 0) next.headers[c] = value
      else if (r < next.rows.length) next.rows[r][c] = value
    })
  })
  return next
}

export const clearRange = (data: ChartData, r1: number, c1: number, r2: number, c2: number): ChartData => {
  const next = cloneData(data)
  for (let r = Math.min(r1, r2); r <= Math.max(r1, r2); r++) {
    for (let c = Math.min(c1, c2); c <= Math.max(c1, c2); c++) {
      if (r < 0) next.headers[c] = ''
      else if (next.rows[r]) next.rows[r][c] = ''
    }
  }
  return next
}

export const getRange = (data: ChartData, r1: number, c1: number, r2: number, c2: number): string[][] => {
  const out: string[][] = []
  for (let r = Math.min(r1, r2); r <= Math.max(r1, r2); r++) {
    const line: string[] = []
    for (let c = Math.min(c1, c2); c <= Math.max(c1, c2); c++) line.push(cell(data, r, c))
    out.push(line)
  }
  return out
}

export const insertRows = (data: ChartData, at: number, count = 1): ChartData => {
  const next = cloneData(data)
  const width = columnCount(next)
  const blank = () => Array.from({ length: width }, () => '')
  next.rows.splice(Math.max(0, Math.min(at, next.rows.length)), 0, ...Array.from({ length: count }, blank))
  return next
}

export const deleteRows = (data: ChartData, from: number, to: number): ChartData => {
  const next = cloneData(data)
  const lo = Math.max(0, Math.min(from, to))
  const hi = Math.min(next.rows.length - 1, Math.max(from, to))
  next.rows.splice(lo, hi - lo + 1)
  if (!next.rows.length) next.rows.push(Array.from({ length: columnCount(data) }, () => ''))
  return next
}

export const insertColumns = (data: ChartData, at: number, count = 1): ChartData => {
  const next = cloneData(data)
  const index = Math.max(0, Math.min(at, columnCount(next)))
  const blanks = Array.from({ length: count }, () => '')
  next.headers.splice(index, 0, ...blanks)
  next.rows.forEach((r) => r.splice(index, 0, ...blanks))
  return next
}

export const deleteColumns = (data: ChartData, from: number, to: number): ChartData => {
  const next = cloneData(data)
  const width = columnCount(next)
  const lo = Math.max(0, Math.min(from, to))
  const hi = Math.min(width - 1, Math.max(from, to))
  if (hi - lo + 1 >= width) {
    // Keep one column so the grid never disappears.
    return { headers: [''], rows: next.rows.map(() => ['']) }
  }
  next.headers.splice(lo, hi - lo + 1)
  next.rows.forEach((r) => r.splice(lo, hi - lo + 1))
  return next
}

/** Swap rows and columns; the header row becomes the first column. */
export const transposeData = (data: ChartData): ChartData => {
  const matrix = [data.headers, ...data.rows]
  const width = columnCount(data)
  const out: string[][] = Array.from({ length: width }, (_, c) => matrix.map((r) => r[c] ?? ''))
  return { headers: out[0] ?? [''], rows: out.slice(1).length ? out.slice(1) : [out[0].map(() => '')] }
}

/** Stable sort of the body rows by one column; numbers compare numerically. */
export const sortRowsBy = (data: ChartData, col: number, dir: 'asc' | 'desc'): ChartData => {
  const next = cloneData(data)
  const filled = next.rows.filter((r) => !isEmptyRow(r))
  const empty = next.rows.filter((r) => isEmptyRow(r))
  const key = (r: string[]) => r[col] ?? ''
  filled.sort((a, b) => {
    const na = parseNumber(key(a))
    const nb = parseNumber(key(b))
    let cmp: number
    if (na !== null && nb !== null) cmp = na - nb
    else if (na !== null) cmp = -1
    else if (nb !== null) cmp = 1
    else cmp = key(a).localeCompare(key(b), undefined, { numeric: true, sensitivity: 'base' })
    return dir === 'asc' ? cmp : -cmp
  })
  next.rows = [...filled, ...empty]
  return next
}

// ─── Keeping the selection in step with structural edits ───

/** `map[old] = new index`, or -1 when the column/row was deleted. */
export type IndexMap = number[]

export const insertionMap = (length: number, at: number, count: number): IndexMap =>
  Array.from({ length }, (_, i) => (i >= at ? i + count : i))

export const deletionMap = (length: number, from: number, to: number): IndexMap => {
  const lo = Math.min(from, to)
  const hi = Math.max(from, to)
  return Array.from({ length }, (_, i) => (i < lo ? i : i > hi ? i - (hi - lo + 1) : -1))
}

export const remapSelection = (
  selection: ChartDataSelection,
  maps: { columns?: IndexMap; rows?: IndexMap },
): ChartDataSelection => {
  const next = { ...selection }
  if (maps.columns) {
    const m = maps.columns
    if (next.labelColumn >= 0) next.labelColumn = m[next.labelColumn] ?? next.labelColumn
    next.excludedColumns = next.excludedColumns.map((c) => m[c] ?? c).filter((c) => c >= 0)
  }
  if (maps.rows) {
    const m = maps.rows
    next.excludedRows = next.excludedRows.map((r) => m[r] ?? r).filter((r) => r >= 0)
  }
  return next
}

export const DEFAULT_SELECTION: ChartDataSelection = {
  labelColumn: 0,
  excludedColumns: [],
  excludedRows: [],
  seriesInRows: false,
}
