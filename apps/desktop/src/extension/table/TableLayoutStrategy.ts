import { Point, classRegistry, LayoutStrategy } from 'fabric'
import type { FabricObject, LayoutStrategyResult, StrictLayoutContext, Textbox } from 'fabric'

/**
 * Adapted from the fabric.js table extension proposal (fabricjs/fabric.js#10852),
 * ported to fabric v6.
 */

export type TableVerticalAlign = 'top' | 'middle' | 'bottom'

export interface TableCell extends FabricObject {
  _isCell: true
  _row: number
  _col: number
  _colspan?: number
  _rowspan?: number
  _isMerged?: boolean
  _mergeParent?: { row: number; col: number } | null
  _text?: TableCellText
  _hasCustomFill?: boolean
  _hasCustomStroke?: boolean
}

export interface TableCellText extends Textbox {
  _isCellText: true
  _row: number
  _col: number
  _cell?: TableCell
  verticalAlign?: TableVerticalAlign
}

export interface TableLayoutOptions {
  rows: number
  cols: number
  cellWidth: number
  minCellWidth: number
  minCellHeight: number
  cellPadding: number
  cellSpacing: number
  cellStrokeWidth: number
}

export class TableLayoutStrategy extends LayoutStrategy {
  static type = 'table-layout'

  declare rows: number
  declare cols: number
  declare minCellWidth: number
  declare minCellHeight: number
  declare cellPadding: number
  declare cellSpacing: number
  declare cellStrokeWidth: number
  declare columnWidths: number[]
  declare rowHeights: number[]
  declare manualRowHeights: (number | null)[]

  constructor(options: Partial<TableLayoutOptions> = {}) {
    super()
    const defaultWidth = options.cellWidth ?? 100
    this.rows = options.rows ?? 3
    this.cols = options.cols ?? 3
    this.minCellWidth = options.minCellWidth ?? 40
    this.minCellHeight = options.minCellHeight ?? 40
    this.cellPadding = options.cellPadding ?? 8
    this.cellSpacing = options.cellSpacing ?? 0
    this.cellStrokeWidth = options.cellStrokeWidth ?? 1
    this.columnWidths = new Array(this.cols).fill(defaultWidth)
    this.rowHeights = new Array(this.rows).fill(this.minCellHeight)
    this.manualRowHeights = new Array(this.rows).fill(null)
  }

  override shouldPerformLayout() {
    return true
  }

  override calcBoundingBox(objects: FabricObject[], context: StrictLayoutContext): LayoutStrategyResult | undefined {
    const textsByCell = this.indexTextsByCell(objects)
    this.rowHeights = this.calculateRowHeights(textsByCell)

    const contentWidth = this.columnWidths.reduce((sum, w) => sum + w, 0) + (this.cols - 1) * this.cellSpacing
    const contentHeight = this.rowHeights.reduce((sum, h) => sum + h, 0) + (this.rows - 1) * this.cellSpacing

    const columnXPositions = this.buildPositions(this.cols, this.columnWidths, this.cellSpacing)
    const rowYPositions = this.buildPositions(this.rows, this.rowHeights, this.cellSpacing)

    this.positionCells(objects, contentWidth, contentHeight, columnXPositions, rowYPositions)

    const size = new Point(contentWidth + this.cellStrokeWidth, contentHeight + this.cellStrokeWidth)

    if (context.type === 'initialization' || !context.target) {
      return { center: new Point(0, 0), size }
    }
    return { center: context.target.getRelativeCenterPoint(), size }
  }

  private indexTextsByCell(objects: FabricObject[]): Map<string, TableCellText> {
    const textsByCell = new Map<string, TableCellText>()
    for (const obj of objects) {
      const text = obj as TableCellText
      if (text._isCellText) textsByCell.set(`${text._row},${text._col}`, text)
    }
    return textsByCell
  }

  /** Width available to the text of the cell at (row, col), honouring colspan. */
  private spannedWidth(col: number, colspan: number) {
    let width = 0
    for (let c = 0; c < colspan; c++) {
      width += this.columnWidths[col + c] ?? 0
      if (c > 0) width += this.cellSpacing
    }
    return width
  }

  private calculateRowHeights(textsByCell: Map<string, TableCellText>): number[] {
    const heights: number[] = []
    for (let r = 0; r < this.rows; r++) {
      let maxTextHeight = 0
      for (let c = 0; c < this.cols; c++) {
        const text = textsByCell.get(`${r},${c}`)
        if (!text) continue
        const cell = text._cell
        if (cell?._isMerged) continue
        const colspan = cell?._colspan ?? 1
        // `width` is a Textbox layout property, so setting it re-wraps the text.
        text.set('width', Math.max(1, this.spannedWidth(c, colspan) - this.cellPadding * 2))
        // Row-spanning cells distribute their height over several rows; they
        // only force growth on the last row they cover (handled below).
        if ((cell?._rowspan ?? 1) > 1) continue
        maxTextHeight = Math.max(maxTextHeight, text.calcTextHeight())
      }
      const manualHeight = this.manualRowHeights[r]
      const textNeeds = maxTextHeight + this.cellPadding * 2
      const baseHeight = manualHeight != null ? manualHeight : this.minCellHeight
      heights.push(Math.max(baseHeight, textNeeds))
    }

    // Make sure row-spanning cells have enough room for their text.
    for (const text of textsByCell.values()) {
      const cell = text._cell
      const rowspan = cell?._rowspan ?? 1
      if (!cell || cell._isMerged || rowspan <= 1) continue
      const start = cell._row
      const end = Math.min(this.rows, start + rowspan)
      let available = (end - start - 1) * this.cellSpacing
      for (let r = start; r < end; r++) available += heights[r]
      const needed = text.calcTextHeight() + this.cellPadding * 2
      if (needed > available) heights[end - 1] += needed - available
    }
    return heights
  }

  private buildPositions(count: number, sizes: number[], spacing: number): number[] {
    const positions = [0]
    for (let i = 0; i < count - 1; i++) {
      positions.push(positions[i] + sizes[i] + spacing)
    }
    return positions
  }

  private positionCells(
    objects: FabricObject[],
    contentWidth: number,
    contentHeight: number,
    columnXPositions: number[],
    rowYPositions: number[],
  ) {
    for (const obj of objects) {
      const cell = obj as TableCell
      if (!cell._isCell || cell._isMerged) continue

      const colspan = cell._colspan ?? 1
      const rowspan = cell._rowspan ?? 1

      const cellWidth = this.spannedWidth(cell._col, colspan)
      let cellHeight = 0
      for (let r = 0; r < rowspan; r++) {
        cellHeight += this.rowHeights[cell._row + r] ?? 0
        if (r > 0) cellHeight += this.cellSpacing
      }

      const x = columnXPositions[cell._col] - contentWidth / 2 + cellWidth / 2
      const y = rowYPositions[cell._row] - contentHeight / 2 + cellHeight / 2

      cell.set({ left: x, top: y, width: cellWidth, height: cellHeight, originX: 'center', originY: 'center' })
      cell.setCoords()

      const text = cell._text
      if (text) {
        const textWidth = Math.max(1, cellWidth - this.cellPadding * 2)
        // Horizontal alignment is handled by the textbox itself; keep the box
        // centred in the cell and let textAlign place the lines.
        text.set({
          left: x,
          top: this.calculateTextY(y, cellHeight, text),
          width: textWidth,
          originX: 'center',
          originY: 'center',
        })
        text.setCoords()
      }
    }
  }

  private calculateTextY(cellY: number, cellHeight: number, text: TableCellText): number {
    const textHeight = text.calcTextHeight()
    const vAlign = text.verticalAlign ?? 'middle'
    if (vAlign === 'top') return cellY - cellHeight / 2 + textHeight / 2 + this.cellPadding
    if (vAlign === 'bottom') return cellY + cellHeight / 2 - textHeight / 2 - this.cellPadding
    return cellY
  }

  getColumnWidth(col: number): number {
    return this.columnWidths[col] ?? this.minCellWidth
  }

  getRowHeight(row: number): number {
    return this.rowHeights[row] ?? this.minCellHeight
  }
}

classRegistry.setClass(TableLayoutStrategy, TableLayoutStrategy.type)
