/**
 * Splits laid-out lines into columns. Lines arrive stacked in one tall column
 * (top and glyph height per line); the result gives each line a column and its
 * top inside that column.
 */

export interface StackedLine {
  /** Top in the single tall column */
  top: number
  /** Height of the line's glyphs: a column ends at its last line's top + glyph */
  glyph: number
}

export interface ColumnPlacement {
  column: number
  /** Top inside its column */
  top: number
}

const EPSILON = 0.5

/**
 * Fills columns one after another, each up to `limit` tall. Returns null if
 * that needs more than `columns` columns, unless `overflowLast` keeps the
 * remainder in the last column (a fixed-size box).
 */
export function packColumns(lines: StackedLine[], columns: number, limit: number, overflowLast = false): ColumnPlacement[] | null {
  const placements: ColumnPlacement[] = []
  let column = 0
  let columnStart = 0
  let columnTop = lines[0]?.top ?? 0
  for (let i = 0; i < lines.length; i++) {
    const bottom = lines[i].top + lines[i].glyph - columnTop
    const lastColumn = column >= columns - 1
    if (bottom > limit + EPSILON && i > columnStart && !(lastColumn && overflowLast)) {
      if (lastColumn) return null
      column++
      columnStart = i
      // Space before the first line of a column is dropped
      columnTop = lines[i].top
    }
    placements.push({ column, top: lines[i].top - columnTop })
  }
  return placements
}

/** Columns of even height: the shortest column height whose packing fits */
export function balanceColumns(lines: StackedLine[], columns: number): ColumnPlacement[] {
  if (columns <= 1 || lines.length <= 1) return lines.map((line) => ({ column: 0, top: line.top - (lines[0]?.top ?? 0) }))
  const total = lines[lines.length - 1].top + lines[lines.length - 1].glyph - lines[0].top
  let lo = Math.max(...lines.map((line) => line.glyph))
  let hi = total
  let best = packColumns(lines, columns, hi) ?? lines.map((line) => ({ column: 0, top: line.top - lines[0].top }))
  for (let i = 0; i < 30 && hi - lo > EPSILON; i++) {
    const mid = (lo + hi) / 2
    const packed = packColumns(lines, columns, mid)
    if (packed) {
      best = packed
      hi = mid
    } else {
      lo = mid
    }
  }
  return best
}
