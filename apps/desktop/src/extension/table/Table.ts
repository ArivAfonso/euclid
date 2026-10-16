import {
  Group,
  Rect,
  Textbox,
  LayoutManager,
  classRegistry,
  Control,
  Point,
  util,
  type TOptions,
  type Abortable,
  type FabricObject,
  type GroupProps,
  type SerializedGroupProps,
  type TOriginX,
  type TOriginY,
} from 'fabric'
import {
  TableLayoutStrategy,
  type TableCell,
  type TableCellText,
  type TableVerticalAlign,
} from './TableLayoutStrategy'
import { createTableControls } from './tableControls'

/**
 * Table object: a Group of cell Rects + cell Textboxes laid out by
 * TableLayoutStrategy. Adapted from the fabric.js table extension proposal
 * (fabricjs/fabric.js#10852) and ported to fabric v6.
 */

export type TableTextAlign = 'left' | 'center' | 'right' | 'justify'

export interface TableDefaults {
  cellWidth: number
  minCellWidth: number
  minCellHeight: number
  cellPadding: number
  cellSpacing: number
  cellStrokeWidth: number
  cellStroke: string
  cellFill: string
  textFill: string
  fontFamily: string
  fontSize: number
  fontWeight: string
  fontStyle: string
  textAlign: TableTextAlign
  verticalAlign: TableVerticalAlign
  lineHeight: number
  borderThreshold: number
  indicatorOffset: number
  indicatorRadius: number
  indicatorHitRadius: number
  showInsertIndicators: boolean
  showDeleteIndicators: boolean
  columnInsertMode: 'redistribute' | 'expand'
  edgeResizeMode: 'single' | 'proportional'
  reflowOriginX: TOriginX
  reflowOriginY: TOriginY
}

/** Per-cell style that can be read/applied from the UI. */
export interface TableCellStyle {
  fill: string
  stroke: string
  textFill: string
  fontFamily: string
  fontSize: number
  fontWeight: string
  fontStyle: string
  underline: boolean
  linethrough: boolean
  textAlign: TableTextAlign
  verticalAlign: TableVerticalAlign
  lineHeight: number
  charSpacing: number
}

export interface CellData extends Partial<TableCellStyle> {
  row: number
  col: number
  hasCustomFill?: boolean
  hasCustomStroke?: boolean
  text?: string
  colspan?: number
  rowspan?: number
  isMerged?: boolean
  mergeParent?: { row: number; col: number } | null
}

export interface SerializedTableProps extends SerializedGroupProps {
  rows: number
  cols: number
  columnWidths: number[]
  rowHeights: number[]
  manualRowHeights: (number | null)[]
  minCellWidth: number
  minCellHeight: number
  cellPadding: number
  cellSpacing: number
  cellFill: string
  cellStroke: string
  cellStrokeWidth: number
  edgeResizeMode?: 'single' | 'proportional'
  columnInsertMode?: 'redistribute' | 'expand'
  showInsertIndicators?: boolean
  showDeleteIndicators?: boolean
  reflowOriginX?: TOriginX
  reflowOriginY?: TOriginY
  cellData: CellData[]
}

export interface TableBorderInfo {
  type: 'col' | 'row'
  index: number
  position: number
}

export interface CellPosition {
  row: number
  col: number
}

/** Keys accepted by the Table constructor that must not reach Group#setOptions. */
const TABLE_OPTION_KEYS: (keyof TableDefaults)[] = [
  'cellWidth', 'minCellWidth', 'minCellHeight', 'cellPadding', 'cellSpacing',
  'cellStrokeWidth', 'cellStroke', 'cellFill', 'textFill', 'fontFamily', 'fontSize',
  'fontWeight', 'fontStyle', 'textAlign', 'verticalAlign', 'lineHeight',
  'borderThreshold', 'indicatorOffset', 'indicatorRadius', 'indicatorHitRadius',
  'showInsertIndicators', 'showDeleteIndicators', 'columnInsertMode', 'edgeResizeMode',
  'reflowOriginX', 'reflowOriginY',
]

/** Serialized keys that are rebuilt from cell data rather than passed to Group. */
const SERIALIZED_TABLE_KEYS = [
  'type', 'objects', 'layoutManager', 'rows', 'cols', 'columnWidths', 'rowHeights',
  'manualRowHeights', 'cellData',
] as const

const SELECTION_FILL = 'rgba(59, 130, 246, 0.10)'

type TOCoord = NonNullable<ReturnType<Group['findControl']>>['coord']

export class Table extends Group {
  static type = 'Table'

  declare cellFill: string
  declare cellStroke: string
  declare cellStrokeWidth: number
  declare borderThreshold: number
  declare indicatorOffset: number
  declare indicatorRadius: number
  declare indicatorHitRadius: number
  declare showInsertIndicators: boolean
  declare showDeleteIndicators: boolean
  declare columnInsertMode: 'redistribute' | 'expand'
  declare edgeResizeMode: 'single' | 'proportional'
  declare reflowOriginX: TOriginX
  declare reflowOriginY: TOriginY

  _selectedCells: CellPosition[] = []
  _selectionAnchor: CellPosition | null = null
  _selectionFocus: CellPosition | null = null
  _hoveredBorder: TableBorderInfo | null = null
  _hoveredDeleteIndicator: { type: 'row' | 'col'; index: number; hasMerge: boolean } | null = null
  _isDraggingBorder = false
  /** Set while a cell's text is being edited through the overlay editor. */
  _editingCell: CellPosition | null = null

  static defaults: TableDefaults = {
    cellWidth: 120,
    minCellWidth: 24,
    minCellHeight: 40,
    cellPadding: 8,
    cellSpacing: 0,
    cellStrokeWidth: 1,
    cellStroke: '#d4d4d8',
    cellFill: '#ffffff',
    textFill: '#18181b',
    fontFamily: 'Roboto',
    fontSize: 16,
    fontWeight: 'normal',
    fontStyle: 'normal',
    textAlign: 'center',
    verticalAlign: 'middle',
    lineHeight: 1.16,
    borderThreshold: 5,
    indicatorOffset: 20,
    indicatorRadius: 8,
    indicatorHitRadius: 10,
    showInsertIndicators: true,
    showDeleteIndicators: true,
    columnInsertMode: 'redistribute',
    edgeResizeMode: 'single',
    reflowOriginX: 'left',
    reflowOriginY: 'top',
  }

  constructor(rows = 3, cols = 3, options: Partial<GroupProps & TableDefaults> = {}) {
    const config: TableDefaults = { ...Table.defaults }
    const groupOptions: Record<string, any> = {}
    for (const [key, value] of Object.entries(options)) {
      if (value === undefined) continue
      if ((TABLE_OPTION_KEYS as string[]).includes(key)) (config as any)[key] = value
      else groupOptions[key] = value
    }

    const strategy = new TableLayoutStrategy({
      rows,
      cols,
      cellWidth: config.cellWidth,
      minCellWidth: config.minCellWidth,
      minCellHeight: config.minCellHeight,
      cellPadding: config.cellPadding,
      cellSpacing: config.cellSpacing,
      cellStrokeWidth: config.cellStrokeWidth,
    })

    super(Table.createCells(rows, cols, config), {
      ...groupOptions,
      layoutManager: new LayoutManager(strategy),
      subTargetCheck: false,
      interactive: false,
      stroke: undefined,
      strokeWidth: 0,
    })

    this.cellFill = config.cellFill
    this.cellStroke = config.cellStroke
    this.cellStrokeWidth = config.cellStrokeWidth
    this.borderThreshold = config.borderThreshold
    this.indicatorOffset = config.indicatorOffset
    this.indicatorRadius = config.indicatorRadius
    this.indicatorHitRadius = config.indicatorHitRadius
    this.showInsertIndicators = config.showInsertIndicators
    this.showDeleteIndicators = config.showDeleteIndicators
    this.columnInsertMode = config.columnInsertMode
    this.edgeResizeMode = config.edgeResizeMode
    this.reflowOriginX = config.reflowOriginX
    this.reflowOriginY = config.reflowOriginY

    this.controls = createTableControls()
    this.lockScalingFlip = true
    // Render cells directly instead of through a group bitmap cache: fabric
    // caps cache size, so large or zoomed tables would show blurry text.
    this.objectCaching = false
    // Bake transformer scaling into real sizes so the panel shows true values.
    this.on('modified', () => this.bakeScale())
  }

  override _onObjectAdded(object: FabricObject) {
    // Cells are created in table-local coordinates, keep them as they are.
    this.enterGroup(object, false)
    this.fire('object:added', { target: object })
    object.fire('added', { target: this })
  }

  /** Position of the given origin point, in the same plane as left/top. */
  getAnchorPoint(originX: TOriginX, originY: TOriginY): Point {
    return this.translateToOriginPoint(this.getRelativeCenterPoint(), originX, originY)
  }

  private triggerLayoutWithAnchor() {
    const anchor = this.getAnchorPoint(this.reflowOriginX, this.reflowOriginY)
    this.triggerLayout()
    this.setPositionByOrigin(anchor, this.reflowOriginX, this.reflowOriginY)
    this.setCoords()
    this.dirty = true
  }

  /** Re-run the layout keeping the reflow origin fixed. */
  relayout() {
    this.triggerLayoutWithAnchor()
  }

  /** Notify listeners (UI panels) that table content/structure changed. */
  notifyChange() {
    this.fire('table:changed' as any, { target: this } as any)
  }

  private notifySelection() {
    this.fire('table:selection' as any, { target: this } as any)
  }

  private static createCellPair(row: number, col: number, config: TableDefaults): [TableCell, TableCellText] {
    const cell = new Rect({
      width: config.cellWidth,
      height: config.minCellHeight,
      fill: config.cellFill,
      stroke: config.cellStroke,
      strokeWidth: config.cellStrokeWidth,
      originX: 'center',
      originY: 'center',
      selectable: false,
      evented: false,
      hasControls: false,
      hasBorders: false,
      objectCaching: false,
    }) as unknown as TableCell

    cell._isCell = true
    cell._row = row
    cell._col = col

    const text = new Textbox('', {
      width: Math.max(1, config.cellWidth - config.cellPadding * 2),
      fontFamily: config.fontFamily,
      fontSize: config.fontSize,
      fontWeight: config.fontWeight as any,
      fontStyle: config.fontStyle as any,
      fill: config.textFill,
      textAlign: config.textAlign,
      lineHeight: config.lineHeight,
      originX: 'center',
      originY: 'center',
      splitByGrapheme: false,
      selectable: false,
      evented: false,
      hasControls: false,
      hasBorders: false,
      objectCaching: false,
    }) as unknown as TableCellText

    text._isCellText = true
    text._row = row
    text._col = col
    text.verticalAlign = config.verticalAlign

    cell._text = text
    text._cell = cell
    return [cell, text]
  }

  private static createCells(rows: number, cols: number, config: TableDefaults): FabricObject[] {
    const objects: FabricObject[] = []
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const [cell, text] = Table.createCellPair(r, c, config)
        objects.push(cell, text)
      }
    }
    return objects
  }

  // ─── Accessors ───

  get strategy(): TableLayoutStrategy | undefined {
    return this.layoutManager?.strategy as TableLayoutStrategy | undefined
  }

  get rows(): number {
    return this.strategy?.rows ?? 0
  }

  get cols(): number {
    return this.strategy?.cols ?? 0
  }

  get columnWidths(): number[] {
    return this.strategy?.columnWidths ?? []
  }

  get rowHeights(): number[] {
    return this.strategy?.rowHeights ?? []
  }

  get minCellWidth(): number {
    return this.strategy?.minCellWidth ?? Table.defaults.minCellWidth
  }

  set minCellWidth(v: number) {
    if (!this.strategy) return
    this.strategy.minCellWidth = v
    this.strategy.columnWidths = this.strategy.columnWidths.map((w) => Math.max(v, w))
    this.triggerLayoutWithAnchor()
  }

  get minCellHeight(): number {
    return this.strategy?.minCellHeight ?? Table.defaults.minCellHeight
  }

  set minCellHeight(v: number) {
    if (!this.strategy) return
    this.strategy.minCellHeight = v
    this.triggerLayoutWithAnchor()
  }

  get cellPadding(): number {
    return this.strategy?.cellPadding ?? Table.defaults.cellPadding
  }

  set cellPadding(v: number) {
    if (!this.strategy) return
    this.strategy.cellPadding = v
    this.triggerLayoutWithAnchor()
  }

  get cellSpacing(): number {
    return this.strategy?.cellSpacing ?? Table.defaults.cellSpacing
  }

  set cellSpacing(v: number) {
    if (!this.strategy) return
    this.strategy.cellSpacing = v
    this.triggerLayoutWithAnchor()
  }

  get cells(): TableCell[] {
    return this._objects.filter((o) => (o as TableCell)._isCell) as TableCell[]
  }

  get cellTexts(): TableCellText[] {
    return this._objects.filter((o) => (o as TableCellText)._isCellText) as TableCellText[]
  }

  getCell(row: number, col: number): TableCell | undefined {
    return this._objects.find(
      (o) => (o as TableCell)._isCell && (o as TableCell)._row === row && (o as TableCell)._col === col,
    ) as TableCell | undefined
  }

  getCellText(row: number, col: number): TableCellText | undefined {
    return this.getCell(row, col)?._text
  }

  getColumnWidth(col: number): number {
    return this.strategy?.getColumnWidth(col) ?? this.minCellWidth
  }

  getRowHeight(row: number): number {
    return this.strategy?.getRowHeight(row) ?? this.minCellHeight
  }

  getRowMinHeight(row: number): number {
    let maxTextHeight = 0
    for (let c = 0; c < this.cols; c++) {
      const cell = this.getCell(row, c)
      if (!cell || cell._isMerged || (cell._rowspan ?? 1) > 1) continue
      const text = cell._text
      if (text) maxTextHeight = Math.max(maxTextHeight, text.calcTextHeight())
    }
    return Math.max(this.minCellHeight, maxTextHeight + this.cellPadding * 2)
  }

  /** Smallest height that still fits the row's text (ignores minCellHeight). */
  getRowContentMinHeight(row: number): number {
    let maxTextHeight = 0
    for (let c = 0; c < this.cols; c++) {
      const cell = this.getCell(row, c)
      if (!cell || cell._isMerged || (cell._rowspan ?? 1) > 1) continue
      const text = cell._text
      if (text) maxTextHeight = Math.max(maxTextHeight, text.calcTextHeight())
    }
    return Math.max(8, maxTextHeight + this.cellPadding * 2)
  }

  setColumnWidth(col: number, width: number) {
    if (!this.strategy || col < 0 || col >= this.cols) return
    this.strategy.columnWidths[col] = Math.max(this.minCellWidth, width)
    this.triggerLayoutWithAnchor()
  }

  setRowHeight(row: number, height: number, manual = true) {
    if (!this.strategy || row < 0 || row >= this.rows) return
    const h = Math.max(this.minCellHeight, height)
    this.strategy.rowHeights[row] = h
    if (manual) this.strategy.manualRowHeights[row] = h
    this.triggerLayoutWithAnchor()
  }

  /** Clear manual heights so rows fit their content again. */
  autoFitRows(rows: number[] = Array.from({ length: this.rows }, (_, i) => i)) {
    if (!this.strategy) return
    rows.forEach((r) => {
      if (this.strategy) this.strategy.manualRowHeights[r] = null
    })
    this.triggerLayoutWithAnchor()
  }

  /** Give the given columns (default all) the same width, keeping their total. */
  distributeColumns(cols: number[] = Array.from({ length: this.cols }, (_, i) => i)) {
    if (!this.strategy || cols.length < 1) return
    const total = cols.reduce((s, c) => s + this.getColumnWidth(c), 0)
    const each = Math.max(this.minCellWidth, total / cols.length)
    cols.forEach((c) => {
      if (this.strategy) this.strategy.columnWidths[c] = each
    })
    this.triggerLayoutWithAnchor()
  }

  /** Give the given rows (default all) the same height, keeping their total. */
  distributeRows(rows: number[] = Array.from({ length: this.rows }, (_, i) => i)) {
    if (!this.strategy || rows.length < 1) return
    const total = rows.reduce((s, r) => s + this.getRowHeight(r), 0)
    const each = Math.max(...rows.map((r) => this.getRowMinHeight(r)), total / rows.length)
    rows.forEach((r) => {
      if (!this.strategy) return
      this.strategy.rowHeights[r] = each
      this.strategy.manualRowHeights[r] = each
    })
    this.triggerLayoutWithAnchor()
  }

  // ─── Structure ───

  private cellConfigFrom(sourceCell: TableCell | undefined, width: number): TableDefaults {
    const sourceText = sourceCell?._text
    const useSource = sourceCell && !sourceCell._isMerged
    return {
      ...Table.defaults,
      cellWidth: width,
      minCellHeight: this.minCellHeight,
      cellPadding: this.cellPadding,
      cellStroke: this.cellStroke,
      cellStrokeWidth: this.cellStrokeWidth,
      cellFill: useSource && sourceCell._hasCustomFill ? (sourceCell.fill as string) : this.cellFill,
      fontFamily: sourceText?.fontFamily ?? Table.defaults.fontFamily,
      fontSize: sourceText?.fontSize ?? Table.defaults.fontSize,
      fontWeight: (sourceText?.fontWeight as string) ?? Table.defaults.fontWeight,
      fontStyle: (sourceText?.fontStyle as string) ?? Table.defaults.fontStyle,
      textFill: (sourceText?.fill as string) ?? Table.defaults.textFill,
      textAlign: (sourceText?.textAlign as TableTextAlign) ?? Table.defaults.textAlign,
      verticalAlign: sourceText?.verticalAlign ?? Table.defaults.verticalAlign,
      lineHeight: sourceText?.lineHeight ?? Table.defaults.lineHeight,
    }
  }

  private shiftIndices(prop: '_row' | '_col', threshold: number, delta: number) {
    for (const obj of this._objects) {
      const item = obj as any
      if ((item._isCell || item._isCellText) && item[prop] >= threshold) item[prop] += delta
      if (item._isCell && item._mergeParent) {
        const key = prop === '_row' ? 'row' : 'col'
        if (item._mergeParent[key] >= threshold) {
          item._mergeParent = { ...item._mergeParent, [key]: item._mergeParent[key] + delta }
        }
      }
    }
  }

  private removeAtIndex(prop: '_row' | '_col', index: number) {
    const toRemove = this._objects.filter((o) => {
      const item = o as any
      return (item._isCell || item._isCellText) && item[prop] === index
    })
    this.remove(...toRemove)
  }

  /**
   * Inserting inside a merged region would split it; unmerge any region that
   * spans across the insertion boundary first.
   */
  private unmergeAcross(type: 'row' | 'col', position: number) {
    if (position <= 0) return
    const count = type === 'row' ? this.rows : this.cols
    if (position >= count) return
    const masters = new Set<string>()
    for (let i = 0; i < (type === 'row' ? this.cols : this.rows); i++) {
      const cell = type === 'row' ? this.getCell(position, i) : this.getCell(i, position)
      if (cell?._isMerged && cell._mergeParent) {
        const { row, col } = cell._mergeParent
        if ((type === 'row' ? row : col) < position) masters.add(`${row},${col}`)
      }
    }
    for (const key of masters) {
      const [r, c] = key.split(',').map(Number)
      this.unmergeCells(r, c)
    }
  }

  addRow(position = this.rows) {
    if (!this.strategy) return
    this.unmergeAcross('row', position)
    const sourceRow = position > 0 ? position - 1 : position < this.rows ? position : null
    const sourceData = Array.from({ length: this.cols }, (_, c) => ({
      cell: sourceRow !== null ? this.getCell(sourceRow, c) : undefined,
      width: this.getColumnWidth(c),
    }))
    this.shiftIndices('_row', position, 1)
    const added: FabricObject[] = []
    for (let c = 0; c < this.cols; c++) {
      const { cell: sourceCell, width } = sourceData[c]
      const [cell, text] = Table.createCellPair(position, c, this.cellConfigFrom(sourceCell, width))
      if (sourceCell?._hasCustomFill && !sourceCell._isMerged) cell._hasCustomFill = true
      added.push(cell, text)
    }
    this.add(...added)
    this.strategy.rows++
    this.strategy.rowHeights.splice(position, 0, this.minCellHeight)
    this.strategy.manualRowHeights.splice(position, 0, null)
    this.clearCellSelection()
    this.triggerLayoutWithAnchor()
    this.notifyChange()
  }

  removeRow(position = this.rows - 1) {
    if (this.rows <= 1 || !this.strategy) return
    this.unmergeRow(position)
    this.removeAtIndex('_row', position)
    this.shiftIndices('_row', position, -1)
    this.strategy.rows--
    this.strategy.rowHeights.splice(position, 1)
    this.strategy.manualRowHeights.splice(position, 1)
    this.clearCellSelection()
    this.triggerLayoutWithAnchor()
    this.notifyChange()
  }

  addColumn(position = this.cols) {
    if (!this.strategy) return
    this.unmergeAcross('col', position)
    const sourceCol = position > 0 ? position - 1 : position < this.cols ? position : null
    const sourceWidth = sourceCol !== null ? this.getColumnWidth(sourceCol) : Table.defaults.cellWidth
    const sourceData = Array.from({ length: this.rows }, (_, r) => ({
      cell: sourceCol !== null ? this.getCell(r, sourceCol) : undefined,
    }))
    this.shiftIndices('_col', position, 1)
    const added: FabricObject[] = []
    for (let r = 0; r < this.rows; r++) {
      const { cell: sourceCell } = sourceData[r]
      const [cell, text] = Table.createCellPair(r, position, this.cellConfigFrom(sourceCell, sourceWidth))
      if (sourceCell?._hasCustomFill && !sourceCell._isMerged) cell._hasCustomFill = true
      added.push(cell, text)
    }
    this.add(...added)
    this.strategy.cols++
    if (this.columnInsertMode === 'expand') {
      this.strategy.columnWidths.splice(position, 0, sourceWidth)
    } else {
      const totalWidth = this.strategy.columnWidths.reduce((sum, w) => sum + w, 0)
      const equalWidth = Math.max(this.minCellWidth, totalWidth / this.strategy.cols)
      this.strategy.columnWidths = new Array(this.strategy.cols).fill(equalWidth)
    }
    this.clearCellSelection()
    this.triggerLayoutWithAnchor()
    this.notifyChange()
  }

  removeColumn(position = this.cols - 1) {
    if (this.cols <= 1 || !this.strategy) return
    this.unmergeColumn(position)
    const totalWidth = this.strategy.columnWidths.reduce((sum, w) => sum + w, 0)
    this.removeAtIndex('_col', position)
    this.shiftIndices('_col', position, -1)
    this.strategy.cols--
    this.strategy.columnWidths.splice(position, 1)
    if (this.columnInsertMode === 'redistribute') {
      const equalWidth = Math.max(this.minCellWidth, totalWidth / this.strategy.cols)
      this.strategy.columnWidths = new Array(this.strategy.cols).fill(equalWidth)
    }
    this.clearCellSelection()
    this.triggerLayoutWithAnchor()
    this.notifyChange()
  }

  /** Grow/shrink the table to the given dimensions (removes from the end). */
  resizeGrid(rows: number, cols: number) {
    rows = Math.max(1, Math.round(rows))
    cols = Math.max(1, Math.round(cols))
    const mode = this.columnInsertMode
    // Growing via the panel should not squash existing columns.
    this.columnInsertMode = 'expand'
    while (this.rows < rows) this.addRow(this.rows)
    while (this.rows > rows) this.removeRow(this.rows - 1)
    while (this.cols < cols) this.addColumn(this.cols)
    while (this.cols > cols) this.removeColumn(this.cols - 1)
    this.columnInsertMode = mode
  }

  // ─── Table-wide styling ───

  updateCellFill(color: string) {
    this.cellFill = color
    this.cells.filter((c) => !c._hasCustomFill).forEach((c) => c.set('fill', color))
    this.dirty = true
    this.notifyChange()
  }

  updateCellStroke(color: string) {
    this.cellStroke = color
    this.cells.filter((c) => !c._hasCustomStroke).forEach((c) => c.set('stroke', color))
    this.dirty = true
    this.notifyChange()
  }

  updateBorderWidth(width: number) {
    this.cellStrokeWidth = width
    if (this.strategy) this.strategy.cellStrokeWidth = width
    this.cells.forEach((c) => c.set('strokeWidth', width))
    this.triggerLayoutWithAnchor()
    this.notifyChange()
  }

  /** Drop per-cell fill/stroke overrides so table-wide colors apply everywhere. */
  resetCustomColors() {
    this.cells.forEach((c) => {
      c._hasCustomFill = false
      c._hasCustomStroke = false
      c.set({ fill: this.cellFill, stroke: this.cellStroke })
    })
    this.dirty = true
    this.notifyChange()
  }

  // ─── Per-cell styling ───

  getCellStyle(row: number, col: number): TableCellStyle {
    const cell = this.getCell(row, col)
    const text = cell?._text
    const d = Table.defaults
    return {
      fill: (cell?.fill as string) ?? this.cellFill,
      stroke: (cell?.stroke as string) ?? this.cellStroke,
      textFill: (text?.fill as string) ?? d.textFill,
      fontFamily: text?.fontFamily ?? d.fontFamily,
      fontSize: text?.fontSize ?? d.fontSize,
      fontWeight: String(text?.fontWeight ?? d.fontWeight),
      fontStyle: (text?.fontStyle as string) ?? d.fontStyle,
      underline: !!text?.underline,
      linethrough: !!text?.linethrough,
      textAlign: (text?.textAlign as TableTextAlign) ?? d.textAlign,
      verticalAlign: text?.verticalAlign ?? d.verticalAlign,
      lineHeight: text?.lineHeight ?? d.lineHeight,
      charSpacing: text?.charSpacing ?? 0,
    }
  }

  /** Cells targeted by style edits: the selection, or every cell when nothing is selected. */
  getTargetCells(): CellPosition[] {
    if (this._selectedCells.length) return [...this._selectedCells]
    return this.cells.filter((c) => !c._isMerged).map((c) => ({ row: c._row, col: c._col }))
  }

  setCellStyle(positions: CellPosition[], style: Partial<TableCellStyle>) {
    const { fill, stroke, textFill, verticalAlign, ...textProps } = style
    for (const { row, col } of positions) {
      const cell = this.getCell(row, col)
      if (!cell || cell._isMerged) continue
      if (fill !== undefined) {
        cell.set('fill', fill)
        cell._hasCustomFill = true
      }
      if (stroke !== undefined) {
        cell.set('stroke', stroke)
        cell._hasCustomStroke = true
        // Draw custom-bordered cells last so neighbours don't cover their edges.
        this.bringCellToFront(cell)
      }
      const text = cell._text
      if (!text) continue
      if (textFill !== undefined) text.set('fill', textFill)
      if (verticalAlign !== undefined) text.verticalAlign = verticalAlign
      if (Object.keys(textProps).length) text.set(textProps as any)
    }
    this.triggerLayoutWithAnchor()
    this.notifyChange()
  }

  private bringCellToFront(cell: TableCell) {
    const idx = this._objects.indexOf(cell)
    if (idx === -1) return
    this._objects.splice(idx, 1)
    this._objects.push(cell)
    const text = cell._text
    if (text) {
      const tIdx = this._objects.indexOf(text)
      if (tIdx !== -1) {
        this._objects.splice(tIdx, 1)
        this._objects.push(text)
      }
    }
  }

  getCellTextValue(row: number, col: number) {
    return this.getCellText(row, col)?.text ?? ''
  }

  setCellTextValue(row: number, col: number, value: string) {
    const cell = this.getCell(row, col)
    if (!cell || cell._isMerged || !cell._text) return
    cell._text.set('text', value)
  }

  // ─── Scale baking ───

  /**
   * Corner handles scale the whole table; convert that scale back into column
   * widths, row heights and font sizes so the table keeps scale 1.
   */
  bakeScale() {
    const sx = this.scaleX
    const sy = this.scaleY
    if (!this.strategy || (Math.abs(sx - 1) < 1e-6 && Math.abs(sy - 1) < 1e-6)) return
    const s = Math.min(sx, sy)
    const st = this.strategy
    const center = this.getCenterPoint()
    st.minCellWidth = Math.max(8, st.minCellWidth * sx)
    st.minCellHeight = Math.max(8, st.minCellHeight * sy)
    st.columnWidths = st.columnWidths.map((w) => w * sx)
    st.manualRowHeights = st.manualRowHeights.map((h) => (h == null ? null : h * sy))
    st.cellPadding *= s
    st.cellSpacing *= s
    this.cellTexts.forEach((t) => t.set('fontSize', Math.max(1, Math.round(t.fontSize * sy * 100) / 100)))
    this.set({ scaleX: 1, scaleY: 1 })
    this.triggerLayout()
    this.setPositionByOrigin(center, 'center', 'center')
    this.setCoords()
    this.dirty = true
    this.notifyChange()
  }

  // ─── Merging ───

  private expandBoundsToIncludeMergedRegions(minRow: number, maxRow: number, minCol: number, maxCol: number) {
    let expanded = true
    while (expanded) {
      expanded = false
      for (let r = minRow; r <= maxRow; r++) {
        for (let c = minCol; c <= maxCol; c++) {
          const cell = this.getCell(r, c)
          if (!cell) continue
          const master = cell._isMerged && cell._mergeParent
            ? this.getCell(cell._mergeParent.row, cell._mergeParent.col)
            : cell
          if (!master) continue
          const endRow = master._row + (master._rowspan ?? 1) - 1
          const endCol = master._col + (master._colspan ?? 1) - 1
          if (master._row < minRow) { minRow = master._row; expanded = true }
          if (master._col < minCol) { minCol = master._col; expanded = true }
          if (endRow > maxRow) { maxRow = endRow; expanded = true }
          if (endCol > maxCol) { maxCol = endCol; expanded = true }
        }
      }
    }
    return { minRow, maxRow, minCol, maxCol }
  }

  private resetCellsInRange(minRow: number, maxRow: number, minCol: number, maxCol: number) {
    for (let r = minRow; r <= maxRow; r++) {
      for (let c = minCol; c <= maxCol; c++) {
        const cell = this.getCell(r, c)
        if (!cell) continue
        cell._colspan = 1
        cell._rowspan = 1
        cell._isMerged = false
        cell._mergeParent = null
        cell.set('visible', true)
        cell._text?.set('visible', true)
      }
    }
  }

  private collectTextInRange(minRow: number, maxRow: number, minCol: number, maxCol: number): string {
    const parts: string[] = []
    for (let r = minRow; r <= maxRow; r++) {
      for (let c = minCol; c <= maxCol; c++) {
        const value = this.getCellText(r, c)?.text?.trim()
        if (value) parts.push(value)
      }
    }
    return parts.join('\n')
  }

  private markSlaveCells(masterRow: number, masterCol: number, rowspan: number, colspan: number) {
    for (let r = masterRow; r < masterRow + rowspan; r++) {
      for (let c = masterCol; c < masterCol + colspan; c++) {
        if (r === masterRow && c === masterCol) continue
        const cell = this.getCell(r, c)
        if (!cell) continue
        cell._isMerged = true
        cell._mergeParent = { row: masterRow, col: masterCol }
        cell.set('visible', false)
        cell._text?.set({ text: '', visible: false })
      }
    }
  }

  canMergeSelection(): boolean {
    return this._selectedCells.length > 1
  }

  canUnmergeSelection(): boolean {
    return this._selectedCells.some(({ row, col }) => {
      const cell = this.getCell(row, col)
      return !!cell && ((cell._colspan ?? 1) > 1 || (cell._rowspan ?? 1) > 1)
    })
  }

  mergeCells(startRow: number, startCol: number, endRow: number, endCol: number) {
    const bounds = this.expandBoundsToIncludeMergedRegions(
      Math.min(startRow, endRow), Math.max(startRow, endRow),
      Math.min(startCol, endCol), Math.max(startCol, endCol),
    )
    const combinedText = this.collectTextInRange(bounds.minRow, bounds.maxRow, bounds.minCol, bounds.maxCol)
    this.resetCellsInRange(bounds.minRow, bounds.maxRow, bounds.minCol, bounds.maxCol)

    const masterCell = this.getCell(bounds.minRow, bounds.minCol)
    if (!masterCell) return
    masterCell._text?.set('text', combinedText)

    const colspan = bounds.maxCol - bounds.minCol + 1
    const rowspan = bounds.maxRow - bounds.minRow + 1
    masterCell._colspan = colspan
    masterCell._rowspan = rowspan
    this.markSlaveCells(bounds.minRow, bounds.minCol, rowspan, colspan)

    this._selectedCells = [{ row: bounds.minRow, col: bounds.minCol }]
    this._selectionAnchor = { row: bounds.minRow, col: bounds.minCol }
    this._selectionFocus = this._selectionAnchor
    this.triggerLayoutWithAnchor()
    this.notifyChange()
    this.notifySelection()
  }

  mergeSelection() {
    if (!this.canMergeSelection()) return
    const rows = this._selectedCells.map((c) => c.row)
    const cols = this._selectedCells.map((c) => c.col)
    this.mergeCells(Math.min(...rows), Math.min(...cols), Math.max(...rows), Math.max(...cols))
  }

  unmergeCells(row: number, col: number) {
    const cell = this.getCell(row, col)
    if (!cell) return
    const colspan = cell._colspan ?? 1
    const rowspan = cell._rowspan ?? 1
    if (colspan === 1 && rowspan === 1) return
    cell._colspan = 1
    cell._rowspan = 1

    for (let r = row; r < row + rowspan; r++) {
      for (let c = col; c < col + colspan; c++) {
        if (r === row && c === col) continue
        const child = this.getCell(r, c)
        if (!child) continue
        child._isMerged = false
        child._mergeParent = null
        // Unmerged cells take the master's look so the region stays coherent.
        child.set({ visible: true, fill: cell.fill, stroke: cell.stroke })
        child._hasCustomFill = cell._hasCustomFill
        child._hasCustomStroke = cell._hasCustomStroke
        const masterText = cell._text
        child._text?.set({
          visible: true,
          fill: masterText?.fill,
          fontFamily: masterText?.fontFamily,
          fontSize: masterText?.fontSize,
          fontWeight: masterText?.fontWeight,
          fontStyle: masterText?.fontStyle,
          textAlign: masterText?.textAlign,
        })
      }
    }
    this.triggerLayoutWithAnchor()
    this.notifyChange()
  }

  unmergeSelection() {
    const masters = this._selectedCells.filter(({ row, col }) => {
      const cell = this.getCell(row, col)
      return !!cell && ((cell._colspan ?? 1) > 1 || (cell._rowspan ?? 1) > 1)
    })
    const first = masters[0]
    masters.forEach(({ row, col }) => this.unmergeCells(row, col))
    if (first) this.selectCell(first.row, first.col)
  }

  private getMergeMaster(cell: TableCell): TableCell | null {
    if (cell._isMerged && cell._mergeParent) {
      return this.getCell(cell._mergeParent.row, cell._mergeParent.col) ?? null
    }
    return (cell._colspan ?? 1) !== 1 || (cell._rowspan ?? 1) !== 1 ? cell : null
  }

  colHasMergeCrossing(col: number): boolean {
    for (let r = 0; r < this.rows; r++) {
      const cell = this.getCell(r, col)
      const master = cell && this.getMergeMaster(cell)
      if (master && (master._colspan ?? 1) > 1) return true
    }
    return false
  }

  rowHasMergeCrossing(row: number): boolean {
    for (let c = 0; c < this.cols; c++) {
      const cell = this.getCell(row, c)
      const master = cell && this.getMergeMaster(cell)
      if (master && (master._rowspan ?? 1) > 1) return true
    }
    return false
  }

  unmergeColumn(col: number) {
    const toUnmerge = new Set<string>()
    for (let r = 0; r < this.rows; r++) {
      const cell = this.getCell(r, col)
      const master = cell && this.getMergeMaster(cell)
      if (master) toUnmerge.add(`${master._row},${master._col}`)
    }
    for (const key of toUnmerge) {
      const [r, c] = key.split(',').map(Number)
      this.unmergeCells(r, c)
    }
  }

  unmergeRow(row: number) {
    const toUnmerge = new Set<string>()
    for (let c = 0; c < this.cols; c++) {
      const cell = this.getCell(row, c)
      const master = cell && this.getMergeMaster(cell)
      if (master) toUnmerge.add(`${master._row},${master._col}`)
    }
    for (const key of toUnmerge) {
      const [r, c] = key.split(',').map(Number)
      this.unmergeCells(r, c)
    }
  }

  // ─── Geometry / hit testing ───

  toLocalPoint(canvasPoint: Point): Point {
    return util.transformPoint(canvasPoint, util.invertTransform(this.calcTransformMatrix()))
  }

  getContentDimensions(): { contentWidth: number; contentHeight: number } {
    const contentWidth = this.columnWidths.reduce((s, w) => s + w, 0) + (this.cols - 1) * this.cellSpacing
    const contentHeight = this.rowHeights.reduce((s, h) => s + h, 0) + (this.rows - 1) * this.cellSpacing
    return { contentWidth, contentHeight }
  }

  toContentPoint(canvasPoint: Point): Point {
    const { contentWidth, contentHeight } = this.getContentDimensions()
    const local = this.toLocalPoint(canvasPoint)
    return new Point(local.x + contentWidth / 2, local.y + contentHeight / 2)
  }

  private findIndexAtPosition(position: number, count: number, getSizeFn: (i: number) => number, spacing: number) {
    let cumulative = 0
    for (let i = 0; i < count; i++) {
      const size = getSizeFn(i)
      if (position >= cumulative && position < cumulative + size) return i
      cumulative += size + spacing
    }
    return -1
  }

  getCellAtPoint(canvasPoint: Point): CellPosition | null {
    const pt = this.toContentPoint(canvasPoint)
    const col = this.findIndexAtPosition(pt.x, this.cols, (c) => this.getColumnWidth(c), this.cellSpacing)
    if (col < 0) return null
    const row = this.findIndexAtPosition(pt.y, this.rows, (r) => this.getRowHeight(r), this.cellSpacing)
    if (row < 0) return null
    const cell = this.getCell(row, col)
    if (cell?._isMerged && cell._mergeParent) return { ...cell._mergeParent }
    return { row, col }
  }

  getBorderPosition(type: 'col' | 'row', index: number): number {
    const { contentWidth, contentHeight } = this.getContentDimensions()
    const sizes = type === 'col' ? this.columnWidths : this.rowHeights
    const contentSize = type === 'col' ? contentWidth : contentHeight
    let pos = 0
    for (let i = 0; i < index; i++) pos += sizes[i] + this.cellSpacing
    return pos - this.cellSpacing / 2 - contentSize / 2
  }

  getColumnCenter(col: number): number {
    const { contentWidth } = this.getContentDimensions()
    let pos = 0
    for (let i = 0; i < col; i++) pos += this.columnWidths[i] + this.cellSpacing
    return pos + this.columnWidths[col] / 2 - contentWidth / 2
  }

  getRowCenter(row: number): number {
    const { contentHeight } = this.getContentDimensions()
    let pos = 0
    for (let i = 0; i < row; i++) pos += this.rowHeights[i] + this.cellSpacing
    return pos + this.rowHeights[row] / 2 - contentHeight / 2
  }

  private findBorderAtPosition(
    position: number, count: number, getSizeFn: (i: number) => number, spacing: number,
    threshold: number, contentSize: number, otherPos: number, otherLimit: number,
  ): { index: number; position: number } | null {
    const halfSpacing = spacing / 2
    let cumulative = 0
    for (let i = 0; i <= count; i++) {
      const isInternal = i > 0 && i < count
      const borderPos = cumulative - halfSpacing
      if (isInternal && Math.abs(position - borderPos) < threshold && otherPos >= 0 && otherPos <= otherLimit) {
        return { index: i, position: borderPos - contentSize / 2 }
      }
      if (i < count) cumulative += getSizeFn(i) + spacing
    }
    return null
  }

  private isBorderInsideMerge(type: 'col' | 'row', index: number, otherIndex: number): boolean {
    const cell = type === 'col' ? this.getCell(otherIndex, index - 1) : this.getCell(index - 1, otherIndex)
    if (!cell) return false
    const master = this.getMergeMaster(cell)
    if (!master) return false
    return type === 'col'
      ? master._col < index && master._col + (master._colspan ?? 1) > index
      : master._row < index && master._row + (master._rowspan ?? 1) > index
  }

  getBorderAtPoint(canvasPoint: Point, threshold = this.borderThreshold): TableBorderInfo | null {
    const pt = this.toContentPoint(canvasPoint)
    const { contentWidth, contentHeight } = this.getContentDimensions()
    const zoom = this.getViewportTransform()[0] || 1
    const tx = threshold / (this.scaleX * zoom)
    const ty = threshold / (this.scaleY * zoom)

    const row = this.findIndexAtPosition(pt.y, this.rows, (r) => this.getRowHeight(r), this.cellSpacing)
    const col = this.findIndexAtPosition(pt.x, this.cols, (c) => this.getColumnWidth(c), this.cellSpacing)

    const colBorder = this.findBorderAtPosition(
      pt.x, this.cols, (c) => this.getColumnWidth(c), this.cellSpacing, tx, contentWidth, pt.y, contentHeight,
    )
    if (colBorder && row >= 0 && !this.isBorderInsideMerge('col', colBorder.index, row)) {
      return { type: 'col', ...colBorder }
    }

    const rowBorder = this.findBorderAtPosition(
      pt.y, this.rows, (r) => this.getRowHeight(r), this.cellSpacing, ty, contentHeight, pt.x, contentWidth,
    )
    if (rowBorder && col >= 0 && !this.isBorderInsideMerge('row', rowBorder.index, col)) {
      return { type: 'row', ...rowBorder }
    }
    return null
  }

  getBorderOrIndicatorAtPoint(canvasPoint: Point, threshold = this.borderThreshold): {
    border: TableBorderInfo
    indicatorSide: 'before' | 'after' | null
    inCircle?: boolean
    hasMerge?: boolean
  } | null {
    const local = this.toLocalPoint(canvasPoint)
    const { contentWidth, contentHeight } = this.getContentDimensions()
    const halfW = contentWidth / 2
    const halfH = contentHeight / 2
    const zoom = this.getViewportTransform()[0] || 1
    const scale = this.scaleX * zoom
    const indicatorOffset = this.indicatorOffset / scale
    const indicatorHitRadius = this.indicatorHitRadius / scale
    const indicatorRadius = this.indicatorRadius / scale

    if (this.showInsertIndicators) {
      for (let i = 0; i <= this.cols; i++) {
        const x = this.getBorderPosition('col', i)
        const indicatorY = -halfH - indicatorOffset
        const inHitbox = local.x >= x - indicatorHitRadius && local.x <= x + indicatorHitRadius
          && local.y >= indicatorY - indicatorHitRadius && local.y <= -halfH
        if (inHitbox) {
          const inCircle = Math.hypot(local.x - x, local.y - indicatorY) <= indicatorRadius
          return { border: { type: 'col', index: i, position: x }, indicatorSide: 'before', inCircle }
        }
      }
      for (let i = 0; i <= this.rows; i++) {
        const y = this.getBorderPosition('row', i)
        const indicatorX = -halfW - indicatorOffset
        const inHitbox = local.x >= indicatorX - indicatorHitRadius && local.x <= -halfW
          && local.y >= y - indicatorHitRadius && local.y <= y + indicatorHitRadius
        if (inHitbox) {
          const inCircle = Math.hypot(local.x - indicatorX, local.y - y) <= indicatorRadius
          return { border: { type: 'row', index: i, position: y }, indicatorSide: 'before', inCircle }
        }
      }
    }

    if (this.showDeleteIndicators) {
      for (let i = 0; i < this.cols; i++) {
        const x = this.getColumnCenter(i)
        const indicatorY = halfH + indicatorOffset
        const inHitbox = local.x >= x - indicatorHitRadius && local.x <= x + indicatorHitRadius
          && local.y >= halfH && local.y <= indicatorY + indicatorHitRadius
        if (inHitbox && this.cols > 1) {
          const inCircle = Math.hypot(local.x - x, local.y - indicatorY) <= indicatorRadius
          return {
            border: { type: 'col', index: i, position: x },
            indicatorSide: 'after',
            inCircle,
            hasMerge: this.colHasMergeCrossing(i),
          }
        }
      }
      for (let i = 0; i < this.rows; i++) {
        const y = this.getRowCenter(i)
        const indicatorX = halfW + indicatorOffset
        const inHitbox = local.x >= halfW && local.x <= indicatorX + indicatorHitRadius
          && local.y >= y - indicatorHitRadius && local.y <= y + indicatorHitRadius
        if (inHitbox && this.rows > 1) {
          const inCircle = Math.hypot(local.x - indicatorX, local.y - y) <= indicatorRadius
          return {
            border: { type: 'row', index: i, position: y },
            indicatorSide: 'after',
            inCircle,
            hasMerge: this.rowHasMergeCrossing(i),
          }
        }
      }
    }

    const border = this.getBorderAtPoint(canvasPoint, threshold)
    return border ? { border, indicatorSide: null } : null
  }

  // ─── Cell selection ───

  get selectedCells(): TableCell[] {
    return this._selectedCells
      .map((pos) => this.getCell(pos.row, pos.col))
      .filter((c): c is TableCell => c !== undefined)
  }

  get hasSelection(): boolean {
    return this._selectedCells.length > 0
  }

  get selectionCount(): number {
    return this._selectedCells.length
  }

  /** Row/column extent of the current selection (merged regions included). */
  getSelectionRange(): { minRow: number; maxRow: number; minCol: number; maxCol: number } | null {
    if (!this._selectedCells.length) return null
    let minRow = Infinity, maxRow = -Infinity, minCol = Infinity, maxCol = -Infinity
    for (const { row, col } of this._selectedCells) {
      const cell = this.getCell(row, col)
      minRow = Math.min(minRow, row)
      minCol = Math.min(minCol, col)
      maxRow = Math.max(maxRow, row + (cell?._rowspan ?? 1) - 1)
      maxCol = Math.max(maxCol, col + (cell?._colspan ?? 1) - 1)
    }
    return { minRow, maxRow, minCol, maxCol }
  }

  selectCell(row: number, col: number, extendSelection = false) {
    if (!extendSelection || !this._selectionAnchor) {
      this._selectedCells = [{ row, col }]
      this._selectionAnchor = { row, col }
    } else {
      this._selectedCells = this.buildSelectionRange(this._selectionAnchor, { row, col })
    }
    this._selectionFocus = { row, col }
    this.dirty = true
    this.notifySelection()
  }

  selectRange(anchor: CellPosition, focus: CellPosition) {
    this._selectionAnchor = { ...anchor }
    this._selectionFocus = { ...focus }
    this._selectedCells = this.buildSelectionRange(anchor, focus)
    this.dirty = true
    this.notifySelection()
  }

  selectRow(row: number) {
    this.selectRange({ row, col: 0 }, { row, col: this.cols - 1 })
  }

  selectColumn(col: number) {
    this.selectRange({ row: 0, col }, { row: this.rows - 1, col })
  }

  private buildSelectionRange(anchor: CellPosition, target: CellPosition): CellPosition[] {
    const bounds = this.expandBoundsToIncludeMergedRegions(
      Math.min(anchor.row, target.row), Math.max(anchor.row, target.row),
      Math.min(anchor.col, target.col), Math.max(anchor.col, target.col),
    )
    const cells: CellPosition[] = []
    const seen = new Set<string>()
    for (let r = bounds.minRow; r <= bounds.maxRow; r++) {
      for (let c = bounds.minCol; c <= bounds.maxCol; c++) {
        const cell = this.getCell(r, c)
        const pos = cell?._isMerged && cell._mergeParent ? cell._mergeParent : { row: r, col: c }
        const key = `${pos.row},${pos.col}`
        if (!seen.has(key)) {
          seen.add(key)
          cells.push({ ...pos })
        }
      }
    }
    return cells
  }

  clearCellSelection() {
    if (!this._selectedCells.length && !this._selectionAnchor) return
    this._selectedCells = []
    this._selectionAnchor = null
    this._selectionFocus = null
    this.dirty = true
    this.notifySelection()
  }

  selectAllCells() {
    this.selectRange({ row: 0, col: 0 }, { row: this.rows - 1, col: this.cols - 1 })
  }

  // ─── Overlay rendering (drawn with the controls, so never exported) ───

  drawSelectionOverlay(ctx: CanvasRenderingContext2D) {
    if (!this._selectedCells.length && !this._hoveredBorder) return

    const zoom = this.getViewportTransform()[0] || 1
    const m = this.calcTransformMatrix()
    ctx.save()
    ctx.transform(m[0], m[1], m[2], m[3], m[4], m[5])
    ctx.strokeStyle = this.borderColor
    ctx.fillStyle = SELECTION_FILL
    ctx.lineWidth = (this.borderScaleFactor || 1) / (this.scaleX * zoom)

    for (const { row, col } of this._selectedCells) {
      const cell = this.getCell(row, col)
      if (!cell || cell._isMerged) continue
      const x = cell.left - cell.width / 2
      const y = cell.top - cell.height / 2
      ctx.fillRect(x, y, cell.width, cell.height)
      ctx.strokeRect(x, y, cell.width, cell.height)
    }

    if (this._hoveredBorder) {
      const { contentWidth, contentHeight } = this.getContentDimensions()
      const { type, position } = this._hoveredBorder
      ctx.lineWidth = ((this.borderScaleFactor || 1) * 1.5) / (this.scaleX * zoom)
      ctx.beginPath()
      if (type === 'col') {
        ctx.moveTo(position, -contentHeight / 2)
        ctx.lineTo(position, contentHeight / 2)
      } else {
        ctx.moveTo(-contentWidth / 2, position)
        ctx.lineTo(contentWidth / 2, position)
      }
      ctx.stroke()
    }
    ctx.restore()
  }

  private drawIndicatorAt(ctx: CanvasRenderingContext2D, local: Point, offset: Point, glyph: 'plus' | 'minus' | 'cross') {
    const vpt = this.getViewportTransform()
    const retina = this.getCanvasRetinaScaling()
    const p = local.transform(this.calcTransformMatrix()).transform(vpt).add(offset)
    const r = this.indicatorRadius
    const lineLen = r / 2

    ctx.save()
    ctx.setTransform(retina, 0, 0, retina, 0, 0)
    ctx.fillStyle = glyph === 'plus' ? this.borderColor : '#ef4444'
    ctx.beginPath()
    ctx.arc(p.x, p.y, r, 0, Math.PI * 2)
    ctx.fill()
    ctx.strokeStyle = '#ffffff'
    ctx.lineWidth = 2
    ctx.lineCap = 'round'
    ctx.beginPath()
    if (glyph === 'cross') {
      ctx.moveTo(p.x - lineLen, p.y - lineLen)
      ctx.lineTo(p.x + lineLen, p.y + lineLen)
      ctx.moveTo(p.x + lineLen, p.y - lineLen)
      ctx.lineTo(p.x - lineLen, p.y + lineLen)
    } else {
      ctx.moveTo(p.x - lineLen, p.y)
      ctx.lineTo(p.x + lineLen, p.y)
      if (glyph === 'plus') {
        ctx.moveTo(p.x, p.y - lineLen)
        ctx.lineTo(p.x, p.y + lineLen)
      }
    }
    ctx.stroke()
    ctx.restore()
  }

  /** Screen-space offset pointing away from the table edge, honouring rotation. */
  private indicatorScreenOffset(dx: number, dy: number) {
    const angle = util.degreesToRadians(this.getTotalAngle())
    return new Point(dx, dy).rotate(angle)
  }

  drawInsertIndicator(ctx: CanvasRenderingContext2D) {
    if (!this.showInsertIndicators || !this._hoveredBorder || this._isDraggingBorder) return
    const { contentWidth, contentHeight } = this.getContentDimensions()
    const { type, position } = this._hoveredBorder
    if (type === 'col') {
      this.drawIndicatorAt(ctx, new Point(position, -contentHeight / 2), this.indicatorScreenOffset(0, -this.indicatorOffset), 'plus')
    } else {
      this.drawIndicatorAt(ctx, new Point(-contentWidth / 2, position), this.indicatorScreenOffset(-this.indicatorOffset, 0), 'plus')
    }
  }

  drawDeleteIndicator(ctx: CanvasRenderingContext2D) {
    if (!this.showDeleteIndicators || !this._hoveredDeleteIndicator || this._isDraggingBorder) return
    const { contentWidth, contentHeight } = this.getContentDimensions()
    const { type, index, hasMerge } = this._hoveredDeleteIndicator
    const glyph = hasMerge ? 'cross' : 'minus'
    if (type === 'col') {
      this.drawIndicatorAt(ctx, new Point(this.getColumnCenter(index), contentHeight / 2), this.indicatorScreenOffset(0, this.indicatorOffset), glyph)
    } else {
      this.drawIndicatorAt(ctx, new Point(contentWidth / 2, this.getRowCenter(index)), this.indicatorScreenOffset(this.indicatorOffset, 0), glyph)
    }
  }

  override _renderControls(ctx: CanvasRenderingContext2D, styleOverride?: any) {
    // Only draw table chrome for the table that is itself the active object
    // (not when it is part of an ActiveSelection, and never during export).
    if (this.canvas && this.canvas.getActiveObject() === this) {
      const retina = this.getCanvasRetinaScaling()
      ctx.save()
      ctx.setTransform(retina, 0, 0, retina, 0, 0)
      ctx.transform(...this.getViewportTransform())
      this.drawSelectionOverlay(ctx)
      ctx.restore()
      this.drawInsertIndicator(ctx)
      this.drawDeleteIndicator(ctx)
    }
    super._renderControls(ctx, styleOverride)
  }

  override findControl(pointer: Point, forTouch = false): { key: string; control: Control; coord: TOCoord } | undefined {
    const parent = super.findControl(pointer, forTouch)
    if (parent || !this.canvas || this.canvas.getActiveObject() !== this) return parent

    const scenePoint = new Point(pointer.x, pointer.y).transform(util.invertTransform(this.canvas.viewportTransform))
    const result = this.getBorderOrIndicatorAtPoint(scenePoint)
    if (!result?.indicatorSide || !result.inCircle) return undefined

    const key = `${result.indicatorSide === 'before' ? 'insert' : 'delete'}_${result.border.type}_${result.border.index}`
    if (!this.controls[key]) {
      this.controls[key] = new Control({
        cursorStyle: 'pointer',
        visible: false,
        actionHandler: () => false,
        actionName: 'indicator',
      })
    }
    this.__corner = key
    const r = this.indicatorRadius
    const tr = this.indicatorHitRadius
    const coord: TOCoord = Object.assign(new Point(pointer.x, pointer.y), {
      corner: {
        tl: new Point(pointer.x - r, pointer.y - r),
        tr: new Point(pointer.x + r, pointer.y - r),
        bl: new Point(pointer.x - r, pointer.y + r),
        br: new Point(pointer.x + r, pointer.y + r),
      },
      touchCorner: {
        tl: new Point(pointer.x - tr, pointer.y - tr),
        tr: new Point(pointer.x + tr, pointer.y - tr),
        bl: new Point(pointer.x - tr, pointer.y + tr),
        br: new Point(pointer.x + tr, pointer.y + tr),
      },
    })
    return { key, control: this.controls[key], coord }
  }

  // ─── Serialization ───

  override toObject(propertiesToInclude: any[] = []): any {
    const cellData: CellData[] = []
    for (let r = 0; r < this.rows; r++) {
      for (let c = 0; c < this.cols; c++) {
        const cell = this.getCell(r, c)
        if (!cell) continue
        const style = this.getCellStyle(r, c)
        cellData.push({
          row: r,
          col: c,
          ...style,
          hasCustomFill: cell._hasCustomFill ?? false,
          hasCustomStroke: cell._hasCustomStroke ?? false,
          text: cell._text?.text ?? '',
          colspan: cell._colspan ?? 1,
          rowspan: cell._rowspan ?? 1,
          isMerged: cell._isMerged ?? false,
          mergeParent: cell._mergeParent ?? null,
        })
      }
    }

    const base = (super.toObject as any)(propertiesToInclude)
    // Children are rebuilt from cellData; don't duplicate them in the JSON.
    delete base.objects
    delete base.layoutManager

    return {
      ...base,
      rows: this.rows,
      cols: this.cols,
      columnWidths: [...this.columnWidths],
      rowHeights: [...this.rowHeights],
      manualRowHeights: [...(this.strategy?.manualRowHeights ?? [])],
      minCellWidth: this.minCellWidth,
      minCellHeight: this.minCellHeight,
      cellPadding: this.cellPadding,
      cellSpacing: this.cellSpacing,
      cellFill: this.cellFill,
      cellStroke: this.cellStroke,
      cellStrokeWidth: this.cellStrokeWidth,
      edgeResizeMode: this.edgeResizeMode,
      columnInsertMode: this.columnInsertMode,
      showInsertIndicators: this.showInsertIndicators,
      showDeleteIndicators: this.showDeleteIndicators,
      reflowOriginX: this.reflowOriginX,
      reflowOriginY: this.reflowOriginY,
      cellData,
    }
  }

  static override async fromObject<T extends TOptions<SerializedTableProps>>(object: T, _abortable?: Abortable): Promise<any> {
    const options: Record<string, any> = { ...object }
    for (const key of SERIALIZED_TABLE_KEYS) delete options[key]

    const table = new Table(object.rows ?? 3, object.cols ?? 3, {
      ...options,
      cellWidth: object.columnWidths?.[0] ?? Table.defaults.cellWidth,
    } as any)

    const st = table.strategy
    if (st) {
      if (object.columnWidths) st.columnWidths = [...object.columnWidths]
      if (object.rowHeights) st.rowHeights = [...object.rowHeights]
      if (object.manualRowHeights) st.manualRowHeights = [...object.manualRowHeights]
    }

    for (const data of object.cellData ?? []) {
      const cell = table.getCell(data.row, data.col)
      if (!cell) continue
      const text = cell._text
      if (data.fill !== undefined) cell.set('fill', data.fill)
      if (data.stroke !== undefined) cell.set('stroke', data.stroke)
      cell._hasCustomFill = data.hasCustomFill ?? false
      cell._hasCustomStroke = data.hasCustomStroke ?? false
      cell._colspan = data.colspan ?? 1
      cell._rowspan = data.rowspan ?? 1
      cell._isMerged = data.isMerged ?? false
      cell._mergeParent = data.mergeParent ?? null
      if (cell._isMerged) cell.set('visible', false)
      if (text) {
        const textProps: Record<string, any> = {
          text: data.text ?? '',
          fill: data.textFill,
          fontFamily: data.fontFamily,
          fontSize: data.fontSize,
          fontWeight: data.fontWeight,
          fontStyle: data.fontStyle,
          underline: data.underline,
          linethrough: data.linethrough,
          textAlign: data.textAlign,
          lineHeight: data.lineHeight,
          charSpacing: data.charSpacing,
        }
        Object.keys(textProps).forEach((k) => textProps[k] === undefined && delete textProps[k])
        text.set(textProps)
        text.verticalAlign = data.verticalAlign ?? 'middle'
        if (cell._isMerged) text.set('visible', false)
      }
    }
    // Custom-bordered cells render last (see setCellStyle).
    table.cells.filter((c) => c._hasCustomStroke).forEach((c) => (table as any).bringCellToFront(c))

    // Relayout without moving the serialized position.
    const anchor = table.getAnchorPoint(table.originX, table.originY)
    table.triggerLayout()
    table.setPositionByOrigin(anchor, table.originX, table.originY)
    table.setCoords()
    return table
  }
}

classRegistry.setClass(Table, Table.type)
