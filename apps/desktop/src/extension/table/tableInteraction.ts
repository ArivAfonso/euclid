import { Point, Textbox, util, type Canvas, type FabricObject, type TPointerEvent } from 'fabric'
import { Table, type CellPosition, type TableBorderInfo, type TableCellStyle } from './Table'

/**
 * Pointer/keyboard/clipboard interaction for Table objects.
 * Adapted from the fabric.js table extension proposal (fabricjs/fabric.js#10852).
 *
 * - click an active table to select a cell, shift+click to extend
 * - drag internal borders to resize columns/rows
 * - double-click / Enter / start typing to edit a cell
 * - arrows / Tab navigate, shift+arrows extend, Escape backs out
 * - Ctrl+C/X/V copy/cut/paste cells (TSV, works with spreadsheets)
 * - Ctrl+M merge, Ctrl+Shift+M unmerge, Ctrl+B/I/U toggle text styles
 * - "+" / "−" indicators around the table insert/remove rows and columns
 */

export interface TableInteractionOptions {
  /** Called after the user changed a table (history / persistence hook). */
  onCommit?: (table: Table) => void
}

interface EditorState {
  textbox: TableCellEditor
  table: Table
  row: number
  col: number
  originalText: string
}

interface ClipboardCell {
  row: number
  col: number
  text: string
  style: TableCellStyle
  customFill: boolean
}

/**
 * Overlay textbox used to edit a cell. Its edits are copied into the table, so
 * it must never report its own modifications to the canvas history.
 */
export class TableCellEditor extends Textbox {
  declare _tableEditor: { table: Table; row: number; col: number }

  override exitEditing() {
    ;(this as any)._textBeforeEdit = this.text
    return super.exitEditing()
  }
}

const CLICK_THRESHOLD = 5
const CURSOR_MAP = ['ew', 'nwse', 'ns', 'nesw']
const MAX_PASTE_ROWS = 200
const MAX_PASTE_COLS = 50

export function getBorderCursor(angle: number, borderType: 'col' | 'row'): string {
  const baseIndex = borderType === 'col' ? 0 : 2
  const normalizedAngle = ((angle % 180) + 180) % 180
  const rotationIndex = Math.round(normalizedAngle / 45) % 4
  return `${CURSOR_MAP[(baseIndex + rotationIndex) % 4]}-resize`
}

/** Resolve the table for a canvas object (the table itself or its cell editor). */
export function getTableFromObject(target: unknown): Table | null {
  if (target instanceof Table) return target
  if (target instanceof TableCellEditor) return target._tableEditor?.table ?? null
  if (target && typeof target === 'object' && 'group' in target && (target as FabricObject).group instanceof Table) {
    return (target as FabricObject).group as Table
  }
  return null
}

function getResizeLimitFeedback(startPosition: number, newPosition: number, dragDelta: number, scale: number) {
  const positionMoved = Math.abs(newPosition - startPosition) >= 0.5
  if (positionMoved || Math.abs(dragDelta) <= 1) return 0
  return (Math.sign(dragDelta) * Math.min(1.5, Math.abs(dragDelta) * 0.1)) / scale
}

function isEditableTarget(target: EventTarget | null) {
  const el = target as HTMLElement | null
  if (!el || !el.tagName) return false
  const tag = el.tagName.toUpperCase()
  return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || el.isContentEditable
}

/** Parse tab-separated text (as produced by spreadsheets), honouring quotes. */
export function parseTSV(text: string): string[][] {
  const rows: string[][] = []
  let row: string[] = []
  let field = ''
  let quoted = false
  const src = text.replace(/\r\n?/g, '\n')
  for (let i = 0; i < src.length; i++) {
    const ch = src[i]
    if (quoted) {
      if (ch === '"' && src[i + 1] === '"') { field += '"'; i++ }
      else if (ch === '"') quoted = false
      else field += ch
    } else if (ch === '"' && field === '') {
      quoted = true
    } else if (ch === '\t') {
      row.push(field); field = ''
    } else if (ch === '\n') {
      row.push(field); rows.push(row); row = []; field = ''
    } else {
      field += ch
    }
  }
  if (field !== '' || row.length) { row.push(field); rows.push(row) }
  return rows
}

function toTSVField(value: string) {
  return /[\t\n"]/.test(value) ? `"${value.replace(/"/g, '""')}"` : value
}

class TableInteractionController {
  private borderDrag: {
    table: Table
    border: TableBorderInfo
    startPoint: Point
    startWidths: number[]
    startHeights: number[]
    selectedCols: number[]
    selectedRows: number[]
    savedSelection: CellPosition[]
    savedAnchor: CellPosition | null
  } | null = null

  private clickStart: { table: Table; point: Point; shiftKey: boolean } | null = null
  private editor: EditorState | null = null
  private finishingEdit = false
  private clipboard: { tsv: string; cells: ClipboardCell[] } | null = null
  private pendingIndicatorClick: {
    table: Table
    border: TableBorderInfo
    side: 'before' | 'after'
    hasMerge?: boolean
  } | null = null

  constructor(private readonly canvas: Canvas, private readonly options: TableInteractionOptions) {}

  // ─── Helpers ───

  private getActiveTable(): Table | null {
    const active = this.canvas.getActiveObject()
    return active instanceof Table ? active : null
  }

  private isControlActive() {
    return !!(this.canvas as unknown as { _currentTransform?: unknown })._currentTransform
  }

  isEditing(table?: Table) {
    return !!this.editor && (!table || this.editor.table === table)
  }

  commit(table: Table) {
    table.setCoords()
    table.notifyChange()
    this.canvas.requestRenderAll()
    // Edits made while the cell editor is open are committed when it closes.
    if (this.editor?.table === table) {
      this.syncEditorFromCell()
      return
    }
    if (this.options.onCommit) this.options.onCommit(table)
    else if (this.canvas.getActiveObject() === table) this.canvas.fire('object:modified', { target: table } as any)
  }

  // ─── Pointer ───

  onMouseMove = (e: { e: TPointerEvent }) => {
    if (this.borderDrag) {
      this.handleBorderDrag(e)
      return
    }
    if (this.isControlActive()) return

    const table = this.getActiveTable()
    if (!table) return

    const viewportPoint = this.canvas.getViewportPoint(e.e)
    const scenePoint = this.canvas.getScenePoint(e.e)
    const prevBorder = table._hoveredBorder
    const prevDelete = table._hoveredDeleteIndicator

    const foundControl = table.findControl(viewportPoint)
    if (foundControl && !foundControl.key.startsWith('insert_') && !foundControl.key.startsWith('delete_')) {
      table._hoveredBorder = null
      table._hoveredDeleteIndicator = null
    } else {
      const result = table.getBorderOrIndicatorAtPoint(scenePoint)
      if (result?.indicatorSide === 'before') {
        table._hoveredBorder = result.border
        table._hoveredDeleteIndicator = null
      } else if (result?.indicatorSide === 'after') {
        table._hoveredBorder = null
        table._hoveredDeleteIndicator = {
          type: result.border.type,
          index: result.border.index,
          hasMerge: result.hasMerge ?? false,
        }
      } else if (result?.border) {
        table._hoveredBorder = result.border
        table._hoveredDeleteIndicator = null
        table.hoverCursor = getBorderCursor(table.getTotalAngle(), result.border.type)
      } else {
        table._hoveredBorder = null
        table._hoveredDeleteIndicator = null
      }
      if (!result?.border || result.indicatorSide) table.hoverCursor = 'move'
    }

    const changed = prevBorder?.index !== table._hoveredBorder?.index
      || prevBorder?.type !== table._hoveredBorder?.type
      || prevDelete?.index !== table._hoveredDeleteIndicator?.index
      || prevDelete?.type !== table._hoveredDeleteIndicator?.type
    if (changed) this.canvas.requestRenderAll()
  }

  private handleBorderDrag(e: { e: TPointerEvent }) {
    const drag = this.borderDrag
    if (!drag) return
    const { table, border, startPoint, startWidths, startHeights, selectedCols, selectedRows } = drag
    const strategy = table.strategy
    if (!strategy) return
    const startLocal = table.toLocalPoint(startPoint)
    const currentLocal = table.toLocalPoint(this.canvas.getScenePoint(e.e))
    const { index, type } = border
    const touchesSelection = (indices: number[]) =>
      indices.length >= 2 && (indices.includes(index - 1) || indices.includes(index))

    if (type === 'col') {
      const delta = currentLocal.x - startLocal.x
      if (touchesSelection(selectedCols)) {
        for (const col of selectedCols) {
          strategy.columnWidths[col] = Math.max(table.minCellWidth, startWidths[col] + delta)
        }
      } else {
        const totalWidth = startWidths[index - 1] + startWidths[index]
        const leftWidth = util.capValue(table.minCellWidth, startWidths[index - 1] + delta, totalWidth - table.minCellWidth)
        strategy.columnWidths[index - 1] = leftWidth
        strategy.columnWidths[index] = totalWidth - leftWidth
      }
    } else {
      const delta = currentLocal.y - startLocal.y
      // Rows behave like a spreadsheet: the border resizes the row above it
      // and the table grows/shrinks. (Splitting a fixed total between two
      // rows that both sit at the minimum height left no room to move.)
      const rowsToResize = touchesSelection(selectedRows) ? selectedRows : [index - 1]
      for (const row of rowsToResize) {
        const h = Math.max(table.getRowContentMinHeight(row), startHeights[row] + delta)
        strategy.rowHeights[row] = h
        strategy.manualRowHeights[row] = h
      }
    }

    table.relayout()
    const newPosition = table.getBorderPosition(type, index)
    const dragDelta = type === 'col' ? currentLocal.x - startLocal.x : currentLocal.y - startLocal.y
    table._hoveredBorder = {
      type,
      index,
      position: newPosition + getResizeLimitFeedback(border.position, newPosition, dragDelta, table.scaleX),
    }
    this.canvas.requestRenderAll()
  }

  onMouseDownBefore = (e: { e: TPointerEvent }) => {
    this.pendingIndicatorClick = null
    const table = this.getActiveTable()
    if (!table || (!table._hoveredBorder && !table._hoveredDeleteIndicator)) return
    const result = table.getBorderOrIndicatorAtPoint(this.canvas.getScenePoint(e.e))
    if (result?.indicatorSide && result.inCircle) {
      this.pendingIndicatorClick = { table, border: result.border, side: result.indicatorSide, hasMerge: result.hasMerge }
    }
  }

  onMouseDown = (e: { target?: FabricObject; e: TPointerEvent; transform?: { corner?: string } | null; alreadySelected?: boolean }) => {
    this.clickStart = null
    if (e.transform?.corner) return
    if (!(e.target instanceof Table)) return
    const table = e.target
    // The first click only selects the table; cells are picked once it is active.
    if (!e.alreadySelected) return

    const point = this.canvas.getScenePoint(e.e)
    const border = table.getBorderAtPoint(point)
    if (border) {
      this.startBorderDrag(table, border, point)
      return
    }
    this.clickStart = { table, point, shiftKey: !!e.e.shiftKey }
  }

  private startBorderDrag(table: Table, border: TableBorderInfo, point: Point) {
    table.lockMovementX = true
    table.lockMovementY = true
    table._isDraggingBorder = true
    const cols = new Set<number>()
    const rows = new Set<number>()
    for (const { row, col } of table._selectedCells) {
      cols.add(col)
      rows.add(row)
    }
    this.borderDrag = {
      table,
      border,
      startPoint: point,
      startWidths: [...table.columnWidths],
      startHeights: [...table.rowHeights],
      selectedCols: [...cols].sort((a, b) => a - b),
      selectedRows: [...rows].sort((a, b) => a - b),
      savedSelection: [...table._selectedCells],
      savedAnchor: table._selectionAnchor,
    }
    this.canvas.requestRenderAll()
  }

  onMouseUp = (e: { e: TPointerEvent }) => {
    if (this.borderDrag) {
      const { table, savedSelection, savedAnchor, startWidths, startHeights } = this.borderDrag
      this.borderDrag = null
      table.lockMovementX = false
      table.lockMovementY = false
      table._isDraggingBorder = false
      table._selectedCells = savedSelection
      table._selectionAnchor = savedAnchor
      table._hoveredBorder = table.getBorderOrIndicatorAtPoint(this.canvas.getScenePoint(e.e))?.border ?? null
      const resized = startWidths.some((w, i) => w !== table.columnWidths[i])
        || startHeights.some((h, i) => h !== table.rowHeights[i])
      if (resized) this.commit(table)
      this.canvas.requestRenderAll()
      return
    }

    if (this.pendingIndicatorClick) {
      const { table, border, side, hasMerge } = this.pendingIndicatorClick
      this.pendingIndicatorClick = null
      if (side === 'before') {
        if (border.type === 'col') table.addColumn(border.index)
        else table.addRow(border.index)
      } else if (hasMerge) {
        if (border.type === 'col') table.unmergeColumn(border.index)
        else table.unmergeRow(border.index)
      } else if (border.type === 'col') {
        table.removeColumn(border.index)
      } else {
        table.removeRow(border.index)
      }
      table._hoveredBorder = null
      table._hoveredDeleteIndicator = null
      this.canvas.setActiveObject(table)
      this.commit(table)
      return
    }

    const click = this.clickStart
    this.clickStart = null
    if (!click) return
    const upPoint = this.canvas.getScenePoint(e.e)
    if (Math.hypot(upPoint.x - click.point.x, upPoint.y - click.point.y) > CLICK_THRESHOLD) return
    const cellPos = click.table.getCellAtPoint(upPoint)
    if (!cellPos) return
    click.table.selectCell(cellPos.row, cellPos.col, click.shiftKey)
    this.canvas.requestRenderAll()
  }

  onDoubleClick = (e: { target?: FabricObject; e: TPointerEvent }) => {
    if (!(e.target instanceof Table)) return
    const cellPos = e.target.getCellAtPoint(this.canvas.getScenePoint(e.e))
    if (cellPos) this.startCellEditing(e.target, cellPos.row, cellPos.col)
  }

  onDeselected = (e: { deselected?: FabricObject[] }) => {
    if (!e.deselected) return
    for (const obj of e.deselected) {
      if (!(obj instanceof Table)) continue
      obj._hoveredBorder = null
      obj._hoveredDeleteIndicator = null
      // Keep the selection while the cell editor (which takes over as active
      // object) is open, it is restored when editing ends.
      if (!this.isEditing(obj)) obj.clearCellSelection()
    }
    this.canvas.requestRenderAll()
  }

  // ─── Cell editing ───

  private getCellTextCenter(table: Table, row: number, col: number) {
    const text = table.getCellText(row, col)
    if (!text) return new Point(0, 0)
    return util.transformPoint(new Point(text.left, text.top), table.calcTransformMatrix())
  }

  startCellEditing(table: Table, row: number, col: number, replaceWith?: string) {
    if (this.editor) this.finishEditing(true)
    if (this.editor) return
    const cell = table.getCell(row, col)
    const cellText = cell?._text
    if (!cell || !cellText || cell._isMerged) return

    table._hoveredBorder = null
    table._hoveredDeleteIndicator = null
    table._isDraggingBorder = false
    table.selectCell(row, col)
    table._editingCell = { row, col }

    const center = this.getCellTextCenter(table, row, col)
    const originalText = cellText.text ?? ''
    const textbox = new TableCellEditor(replaceWith ?? originalText, <any>{
      left: center.x,
      top: center.y,
      width: cellText.width,
      fontFamily: cellText.fontFamily,
      fontSize: cellText.fontSize,
      fontWeight: cellText.fontWeight,
      fontStyle: cellText.fontStyle,
      underline: cellText.underline,
      linethrough: cellText.linethrough,
      fill: cellText.fill,
      textAlign: cellText.textAlign,
      lineHeight: cellText.lineHeight,
      charSpacing: cellText.charSpacing,
      originX: 'center',
      originY: 'center',
      splitByGrapheme: cellText.splitByGrapheme,
      hasControls: false,
      hasBorders: false,
      lockMovementX: true,
      lockMovementY: true,
      editingBorderColor: 'transparent',
      scaleX: table.scaleX,
      scaleY: table.scaleY,
      angle: table.getTotalAngle(),
      excludeFromExport: true,
      objectCaching: false,
      // Keeps the right sidebar on the table panel while editing.
      name: 'table',
    })
    textbox._tableEditor = { table, row, col }

    cellText.set('opacity', 0)
    if (replaceWith !== undefined) {
      cellText.set('text', replaceWith)
      table.relayout()
    }
    this.editor = { textbox, table, row, col, originalText }
    this.canvas.add(textbox)
    textbox.setCoords()
    this.canvas.setActiveObject(textbox)
    textbox.enterEditing()
    if (replaceWith !== undefined) {
      textbox.selectionStart = textbox.selectionEnd = textbox.text.length
      ;(textbox as any)._updateTextarea?.()
    } else {
      textbox.selectAll()
    }
    // Keep editing keystrokes away from the editor-wide hotkeys (arrows would
    // otherwise move the overlay, Delete would remove elements, ...).
    textbox.hiddenTextarea?.addEventListener('keydown', (ev) => ev.stopPropagation())
    this.canvas.requestRenderAll()
  }

  /** Copy the edited cell's current style back onto the overlay editor. */
  private syncEditorFromCell() {
    const ed = this.editor
    if (!ed) return
    const cellText = ed.table.getCellText(ed.row, ed.col)
    if (!cellText) return
    const center = this.getCellTextCenter(ed.table, ed.row, ed.col)
    ed.textbox.set({
      left: center.x,
      top: center.y,
      width: cellText.width,
      fontFamily: cellText.fontFamily,
      fontSize: cellText.fontSize,
      fontWeight: cellText.fontWeight,
      fontStyle: cellText.fontStyle,
      underline: cellText.underline,
      linethrough: cellText.linethrough,
      fill: cellText.fill,
      textAlign: cellText.textAlign,
      lineHeight: cellText.lineHeight,
      charSpacing: cellText.charSpacing,
    })
    ed.textbox.setCoords()
    this.canvas.requestRenderAll()
  }

  finishEditing(shouldExitEditing = true) {
    const ed = this.editor
    if (!ed || this.finishingEdit) return
    this.finishingEdit = true

    const { textbox, table, row, col, originalText } = ed
    const cellText = table.getCellText(row, col)
    cellText?.set({ text: textbox.text, opacity: 1 })
    if (shouldExitEditing && textbox.isEditing) textbox.exitEditing()
    this.editor = null
    table._editingCell = null

    // Re-activate the table only if the editor still owns the selection
    // (Escape/Tab); a click elsewhere already chose a new active object.
    const keepTable = this.canvas.getActiveObject() === textbox
    if (keepTable) this.canvas.setActiveObject(table)
    this.canvas.remove(textbox)

    table.relayout()
    table.setCoords()
    if (keepTable) table.selectCell(row, col)
    else table.clearCellSelection()

    this.finishingEdit = false
    if ((textbox.text ?? '') !== originalText) this.commit(table)
    this.canvas.requestRenderAll()
  }

  onTextChanged = (e: { target: unknown }) => {
    const ed = this.editor
    if (!ed || e.target !== ed.textbox) return
    ed.table.getCellText(ed.row, ed.col)?.set('text', ed.textbox.text)
    ed.table.relayout()
    this.syncEditorFromCell()
  }

  onEditingExited = (e: { target: unknown }) => {
    const textbox = this.editor?.textbox
    if (!textbox || e.target !== textbox) return
    // Fabric is still inside exitEditing and needs the textbox on the canvas.
    // Only finish if that same editor is still open (Tab may have opened a new one).
    queueMicrotask(() => {
      if (this.editor?.textbox === textbox) this.finishEditing(false)
    })
  }

  // ─── Clipboard ───

  private buildClipboard(table: Table) {
    const range = table.getSelectionRange()
    if (!range) return null
    const cells: ClipboardCell[] = []
    const lines: string[] = []
    for (let r = range.minRow; r <= range.maxRow; r++) {
      const fields: string[] = []
      for (let c = range.minCol; c <= range.maxCol; c++) {
        const cell = table.getCell(r, c)
        const value = cell && !cell._isMerged ? cell._text?.text ?? '' : ''
        fields.push(toTSVField(value))
        if (cell && !cell._isMerged) {
          cells.push({
            row: r - range.minRow,
            col: c - range.minCol,
            text: value,
            style: table.getCellStyle(r, c),
            customFill: !!cell._hasCustomFill,
          })
        }
      }
      lines.push(fields.join('\t'))
    }
    return { tsv: lines.join('\n'), cells }
  }

  private clearSelectedText(table: Table) {
    for (const { row, col } of table._selectedCells) table.setCellTextValue(row, col, '')
    table.relayout()
  }

  private ensureSize(table: Table, rows: number, cols: number) {
    const targetRows = Math.min(MAX_PASTE_ROWS, rows)
    const targetCols = Math.min(MAX_PASTE_COLS, cols)
    if (table.rows >= targetRows && table.cols >= targetCols) return
    table.resizeGrid(Math.max(table.rows, targetRows), Math.max(table.cols, targetCols))
  }

  private paste(table: Table, text: string) {
    const range = table.getSelectionRange()
    if (!range) return
    const internal = this.clipboard && this.clipboard.tsv === text.replace(/\r\n?/g, '\n').replace(/\n$/, '')
      ? this.clipboard.cells
      : null
    const anchor = { row: range.minRow, col: range.minCol }

    if (internal) {
      const maxRow = Math.max(...internal.map((c) => c.row))
      const maxCol = Math.max(...internal.map((c) => c.col))
      this.ensureSize(table, anchor.row + maxRow + 1, anchor.col + maxCol + 1)
      for (const data of internal) {
        const r = anchor.row + data.row
        const c = anchor.col + data.col
        const cell = table.getCell(r, c)
        if (!cell || cell._isMerged) continue
        table.setCellTextValue(r, c, data.text)
        const { fill, stroke: _stroke, ...rest } = data.style
        table.setCellStyle([{ row: r, col: c }], data.customFill ? { ...rest, fill } : rest)
      }
      table.selectRange(anchor, { row: anchor.row + maxRow, col: anchor.col + maxCol })
    } else {
      const rows = parseTSV(text)
      if (!rows.length) return
      const single = rows.length === 1 && rows[0].length === 1
      if (single && table.selectionCount > 1) {
        // One value into a multi-cell selection fills every cell.
        for (const { row, col } of table._selectedCells) table.setCellTextValue(row, col, rows[0][0])
      } else {
        const width = Math.max(...rows.map((r) => r.length))
        this.ensureSize(table, anchor.row + rows.length, anchor.col + width)
        rows.forEach((fields, r) => fields.forEach((value, c) => table.setCellTextValue(anchor.row + r, anchor.col + c, value)))
        table.selectRange(anchor, {
          row: Math.min(table.rows - 1, anchor.row + rows.length - 1),
          col: Math.min(table.cols - 1, anchor.col + width - 1),
        })
      }
    }
    table.relayout()
    this.commit(table)
  }

  private clipboardTable(e: ClipboardEvent): Table | null {
    if (this.editor || isEditableTarget(e.target)) return null
    const table = this.getActiveTable()
    return table?.hasSelection ? table : null
  }

  onCopy = (e: ClipboardEvent) => {
    const table = this.clipboardTable(e)
    if (!table) return
    const data = this.buildClipboard(table)
    if (!data) return
    this.clipboard = data
    e.clipboardData?.setData('text/plain', data.tsv)
    e.preventDefault()
    e.stopPropagation()
  }

  onCut = (e: ClipboardEvent) => {
    const table = this.clipboardTable(e)
    if (!table) return
    this.onCopy(e)
    this.clearSelectedText(table)
    this.commit(table)
  }

  onPaste = (e: ClipboardEvent) => {
    const table = this.clipboardTable(e)
    if (!table) return
    const text = e.clipboardData?.getData('text/plain') ?? ''
    // Let images/files fall through to the editor's regular paste handling.
    if (!text) return
    e.preventDefault()
    e.stopPropagation()
    this.paste(table, text)
  }

  // ─── Keyboard ───

  private resolveCell(table: Table, row: number, col: number): CellPosition {
    const cell = table.getCell(row, col)
    return cell?._isMerged && cell._mergeParent ? { ...cell._mergeParent } : { row, col }
  }

  /** Move from `from` in the given direction, stepping over merged spans. */
  private step(table: Table, from: CellPosition, key: string): CellPosition {
    const master = table.getCell(from.row, from.col)
    const rowspan = master && !master._isMerged ? master._rowspan ?? 1 : 1
    const colspan = master && !master._isMerged ? master._colspan ?? 1 : 1
    let { row, col } = from
    switch (key) {
      case 'ArrowUp': row = Math.max(0, row - 1); break
      case 'ArrowDown': row = Math.min(table.rows - 1, row + rowspan); break
      case 'ArrowLeft': col = Math.max(0, col - 1); break
      case 'ArrowRight': col = Math.min(table.cols - 1, col + colspan); break
    }
    return this.resolveCell(table, row, col)
  }

  private tabStep(table: Table, from: CellPosition, backwards: boolean): CellPosition {
    let { row, col } = from
    const total = table.rows * table.cols
    for (let i = 0; i < total; i++) {
      col += backwards ? -1 : 1
      if (col >= table.cols) { col = 0; row = (row + 1) % table.rows }
      if (col < 0) { col = table.cols - 1; row = (row - 1 + table.rows) % table.rows }
      const cell = table.getCell(row, col)
      if (cell && !cell._isMerged) return { row, col }
    }
    return from
  }

  private toggleStyle(table: Table, key: 'fontWeight' | 'fontStyle' | 'underline') {
    const cells = table.getTargetCells()
    const first = cells[0]
    if (!first) return
    const style = table.getCellStyle(first.row, first.col)
    if (key === 'fontWeight') {
      table.setCellStyle(cells, { fontWeight: style.fontWeight === 'bold' || Number(style.fontWeight) >= 600 ? 'normal' : 'bold' })
    } else if (key === 'fontStyle') {
      table.setCellStyle(cells, { fontStyle: style.fontStyle === 'italic' ? 'normal' : 'italic' })
    } else {
      table.setCellStyle(cells, { underline: !style.underline })
    }
    this.commit(table)
  }

  onKeyDown = (e: KeyboardEvent) => {
    const stop = () => {
      e.preventDefault()
      e.stopPropagation()
    }

    const ed = this.editor
    if (ed) {
      if (!ed.textbox.isEditing) return
      if (e.key === 'Escape') {
        stop()
        this.finishEditing(true)
      } else if (e.key === 'Tab') {
        stop()
        const { table, row, col } = ed
        this.finishEditing(true)
        const next = this.tabStep(table, { row, col }, e.shiftKey)
        this.startCellEditing(table, next.row, next.col)
      }
      return
    }

    const table = this.getActiveTable()
    if (!table || isEditableTarget(e.target) || e.isComposing) return
    const mod = e.ctrlKey || e.metaKey
    const key = e.key

    if (key === 'Escape') {
      stop()
      if (table.hasSelection) table.clearCellSelection()
      else this.canvas.discardActiveObject()
      this.canvas.requestRenderAll()
      return
    }

    if (mod && key.toLowerCase() === 'a') {
      stop()
      table.selectAllCells()
      this.canvas.requestRenderAll()
      return
    }

    if (!table.hasSelection) {
      if (key === 'Enter') {
        stop()
        this.startCellEditing(table, 0, 0)
      }
      return
    }

    // Native copy/cut/paste events follow; just keep the editor-wide
    // element clipboard from also reacting.
    if (mod && ['c', 'x', 'v'].includes(key.toLowerCase()) && !e.shiftKey && !e.altKey) {
      e.stopPropagation()
      return
    }

    if (mod && key.toLowerCase() === 'm') {
      stop()
      if (e.shiftKey) table.unmergeSelection()
      else table.mergeSelection()
      this.commit(table)
      return
    }

    if (mod && ['b', 'i', 'u'].includes(key.toLowerCase())) {
      stop()
      const lower = key.toLowerCase()
      this.toggleStyle(table, lower === 'b' ? 'fontWeight' : lower === 'i' ? 'fontStyle' : 'underline')
      return
    }

    if (mod || e.altKey) return

    const current = table._selectionFocus ?? table._selectedCells[0]
    if (!current) return

    if (key === 'Enter' || key === 'F2') {
      stop()
      const target = table._selectedCells[0]
      this.startCellEditing(table, target.row, target.col)
      return
    }

    if (key === 'Delete' || key === 'Backspace') {
      stop()
      this.clearSelectedText(table)
      this.commit(table)
      return
    }

    if (key === 'Tab') {
      stop()
      const next = this.tabStep(table, table._selectedCells[0], e.shiftKey)
      table.selectCell(next.row, next.col)
      this.canvas.requestRenderAll()
      return
    }

    if (key.startsWith('Arrow')) {
      stop()
      if (e.shiftKey) {
        const anchor = table._selectionAnchor ?? current
        table.selectRange(anchor, this.step(table, current, key))
      } else {
        const next = this.step(table, table._selectedCells.length === 1 ? table._selectedCells[0] : current, key)
        table.selectCell(next.row, next.col)
      }
      this.canvas.requestRenderAll()
      return
    }

    // Typing a character replaces the cell content, like a spreadsheet.
    // (Space is left alone: it is the canvas pan modifier.)
    if (key.length === 1 && key !== ' ') {
      stop()
      const target = table._selectedCells[0]
      this.startCellEditing(table, target.row, target.col, key)
    }
  }

  dispose() {
    if (this.editor) this.finishEditing(true)
  }
}

let activeController: TableInteractionController | null = null

/** Record a programmatic table change (e.g. from a UI panel). */
export function commitTableChange(table: Table) {
  if (activeController) activeController.commit(table)
  else table.canvas?.requestRenderAll()
}

/** Open the text editor on a table cell. */
export function startTableCellEditing(table: Table, row: number, col: number) {
  activeController?.startCellEditing(table, row, col)
}

/** Whether the overlay cell editor is open (optionally for a given table). */
export function isEditingTableCell(table?: Table) {
  return !!activeController?.isEditing(table)
}

export function initTableInteraction(canvas: Canvas, options: TableInteractionOptions = {}): () => void {
  const controller = new TableInteractionController(canvas, options)
  activeController = controller

  const handlers: Record<string, (e: any) => void> = {
    'mouse:move': controller.onMouseMove,
    'mouse:down:before': controller.onMouseDownBefore,
    'mouse:down': controller.onMouseDown,
    'mouse:up': controller.onMouseUp,
    'mouse:dblclick': controller.onDoubleClick,
    'text:changed': controller.onTextChanged,
    'text:editing:exited': controller.onEditingExited,
    'selection:cleared': controller.onDeselected,
    'selection:updated': controller.onDeselected,
  }
  Object.entries(handlers).forEach(([name, fn]) => (canvas as any).on(name, fn))

  // Capture phase on window: runs before the editor-wide document/window
  // hotkey and paste handlers so table-specific keys can be claimed.
  const win = canvas.upperCanvasEl.ownerDocument.defaultView ?? window
  win.addEventListener('keydown', controller.onKeyDown, true)
  win.addEventListener('copy', controller.onCopy as EventListener, true)
  win.addEventListener('cut', controller.onCut as EventListener, true)
  win.addEventListener('paste', controller.onPaste as EventListener, true)

  return () => {
    controller.dispose()
    Object.entries(handlers).forEach(([name, fn]) => (canvas as any).off(name, fn))
    win.removeEventListener('keydown', controller.onKeyDown, true)
    win.removeEventListener('copy', controller.onCopy as EventListener, true)
    win.removeEventListener('cut', controller.onCut as EventListener, true)
    win.removeEventListener('paste', controller.onPaste as EventListener, true)
    if (activeController === controller) activeController = null
  }
}
