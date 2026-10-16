import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { Canvas, FabricObject, Point } from 'fabric'
import { defaultControls } from '@/app/fabricControls'
import { Table, initTableInteraction, parseTSV, TableCellEditor } from '@/extension/table'
import { applyTablePreset, cellLabel, columnLabel, getTablePreset } from '@/configs/table'

// Same wiring as useCanvas.
FabricObject.ownDefaults.controls = defaultControls()

const make = (rows = 3, cols = 3, opts: Record<string, any> = {}) =>
  new Table(rows, cols, {
    cellWidth: 100,
    minCellHeight: 40,
    cellPadding: 8,
    cellStrokeWidth: 1,
    left: 50,
    top: 60,
    originX: 'left',
    originY: 'top',
    ...opts,
  } as any)

const sum = (values: number[]) => values.reduce((s, v) => s + v, 0)

/** Scene point at the centre of a cell. */
const cellCenter = (table: Table, row: number, col: number) => {
  const cell = table.getCell(row, col)!
  return new Point(cell.left, cell.top).transform(table.calcTransformMatrix())
}

describe('Table layout', () => {
  it('builds a grid of cells with the requested size', () => {
    const t = make(3, 4)
    expect(t.rows).toBe(3)
    expect(t.cols).toBe(4)
    expect(t.cells).toHaveLength(12)
    expect(t.cellTexts).toHaveLength(12)
    expect(t.columnWidths).toEqual([100, 100, 100, 100])
    expect(t.rowHeights).toEqual([40, 40, 40])
    expect(t.width).toBeCloseTo(401)
    expect(t.height).toBeCloseTo(121)
  })

  it('keeps the left/top position given at construction', () => {
    const t = make()
    expect(t.left).toBeCloseTo(50)
    expect(t.top).toBeCloseTo(60)
  })

  it('positions cells left-to-right, top-to-bottom', () => {
    const t = make(2, 2)
    const a = t.getCell(0, 0)!
    const b = t.getCell(0, 1)!
    const c = t.getCell(1, 0)!
    expect(b.left - a.left).toBeCloseTo(100)
    expect(c.top - a.top).toBeCloseTo(40)
  })

  it('grows a row to fit multi-line text and shrinks back when cleared', () => {
    const t = make(2, 2)
    // Explicit line breaks: jsdom's stub context cannot measure for wrapping.
    t.setCellTextValue(0, 0, 'one\ntwo\nthree\nfour')
    t.relayout()
    expect(t.rowHeights[0]).toBeGreaterThan(40)
    expect(t.rowHeights[1]).toBe(40)
    t.setCellTextValue(0, 0, '')
    t.relayout()
    expect(t.rowHeights[0]).toBe(40)
  })

  it('keeps the top-left corner fixed when the table grows', () => {
    const t = make(2, 2)
    const before = t.getAnchorPoint('left', 'top')
    t.addRow()
    t.addColumn()
    const after = t.getAnchorPoint('left', 'top')
    expect(after.x).toBeCloseTo(before.x)
    expect(after.y).toBeCloseTo(before.y)
  })
})

describe('Table structure', () => {
  it('inserts a row in the middle and shifts the rows below', () => {
    const t = make(2, 2)
    t.setCellTextValue(1, 0, 'second')
    t.addRow(1)
    expect(t.rows).toBe(3)
    expect(t.getCellTextValue(1, 0)).toBe('')
    expect(t.getCellTextValue(2, 0)).toBe('second')
  })

  it('removes a row and keeps at least one', () => {
    const t = make(2, 2)
    t.setCellTextValue(1, 1, 'keep')
    t.removeRow(0)
    expect(t.rows).toBe(1)
    expect(t.getCellTextValue(0, 1)).toBe('keep')
    t.removeRow(0)
    expect(t.rows).toBe(1)
  })

  it('redistributes column widths on insert by default', () => {
    const t = make(1, 2)
    t.addColumn()
    expect(t.cols).toBe(3)
    expect(sum(t.columnWidths)).toBeCloseTo(200)
    t.columnWidths.forEach((w) => expect(w).toBeCloseTo(200 / 3))
  })

  it('grows the table on insert in expand mode', () => {
    const t = make(1, 2, { columnInsertMode: 'expand' })
    t.addColumn(0)
    expect(t.columnWidths).toEqual([100, 100, 100])
  })

  it('resizes the grid to exact dimensions', () => {
    const t = make(2, 2)
    t.resizeGrid(4, 5)
    expect([t.rows, t.cols]).toEqual([4, 5])
    expect(t.cells).toHaveLength(20)
    t.resizeGrid(1, 1)
    expect([t.rows, t.cols]).toEqual([1, 1])
    expect(t.cells).toHaveLength(1)
  })

  it('new rows inherit the text style of the row they are inserted after', () => {
    const t = make(1, 2)
    t.setCellStyle([{ row: 0, col: 0 }], { fontWeight: 'bold', textFill: '#ff0000' })
    t.addRow()
    const style = t.getCellStyle(1, 0)
    expect(style.fontWeight).toBe('bold')
    expect(style.textFill).toBe('#ff0000')
  })
})

describe('Table merging', () => {
  it('merges a range into its top-left cell and combines the text', () => {
    const t = make(3, 3)
    t.setCellTextValue(0, 0, 'a')
    t.setCellTextValue(0, 1, 'b')
    t.mergeCells(0, 0, 1, 1)
    const master = t.getCell(0, 0)!
    expect(master._colspan).toBe(2)
    expect(master._rowspan).toBe(2)
    expect(master.width).toBeCloseTo(200)
    expect(t.getCellTextValue(0, 0)).toBe('a\nb')
    const slave = t.getCell(1, 1)!
    expect(slave._isMerged).toBe(true)
    expect(slave.visible).toBe(false)
  })

  it('maps clicks inside a merged region to the master cell', () => {
    const t = make(3, 3)
    t.mergeCells(0, 0, 1, 1)
    const p = new Point(150, 60).add(new Point(t.left, t.top)) // inside (1,1)
    expect(t.getCellAtPoint(p)).toEqual({ row: 0, col: 0 })
  })

  it('unmerges back to individual visible cells', () => {
    const t = make(3, 3)
    t.mergeCells(0, 0, 1, 2)
    t.unmergeCells(0, 0)
    for (let r = 0; r < 2; r++) {
      for (let c = 0; c < 3; c++) {
        const cell = t.getCell(r, c)!
        expect(cell._isMerged).toBe(false)
        expect(cell.visible).toBe(true)
      }
    }
    expect(t.getCell(0, 0)!.width).toBeCloseTo(100)
  })

  it('expands a selection to cover merged regions it touches', () => {
    const t = make(3, 3)
    t.mergeCells(0, 1, 1, 2)
    t.selectRange({ row: 1, col: 0 }, { row: 1, col: 1 })
    expect(t.getSelectionRange()).toEqual({ minRow: 0, maxRow: 1, minCol: 0, maxCol: 2 })
  })

  it('unmerges a region before inserting a row through it', () => {
    const t = make(3, 2)
    t.mergeCells(0, 0, 1, 0)
    t.addRow(1)
    expect(t.cells.some((c) => c._isMerged)).toBe(false)
    expect(t.rows).toBe(4)
  })

  it('keeps merges below an inserted row pointing at the right master', () => {
    const t = make(3, 2)
    t.mergeCells(1, 0, 2, 0)
    t.addRow(0)
    const master = t.getCell(2, 0)!
    expect(master._rowspan).toBe(2)
    expect(t.getCell(3, 0)!._mergeParent).toEqual({ row: 2, col: 0 })
  })
})

describe('Table styling and selection', () => {
  it('targets every cell when nothing is selected, else the selection', () => {
    const t = make(2, 2)
    expect(t.getTargetCells()).toHaveLength(4)
    t.selectCell(1, 1)
    expect(t.getTargetCells()).toEqual([{ row: 1, col: 1 }])
  })

  it('applies a per-cell style and marks custom fills', () => {
    const t = make(2, 2)
    t.setCellStyle([{ row: 0, col: 1 }], { fill: '#123456', fontSize: 30, verticalAlign: 'top', underline: true })
    const style = t.getCellStyle(0, 1)
    expect(style.fill).toBe('#123456')
    expect(style.fontSize).toBe(30)
    expect(style.verticalAlign).toBe('top')
    expect(style.underline).toBe(true)
    expect(t.getCell(0, 1)!._hasCustomFill).toBe(true)
    // Table-wide fill leaves custom cells alone.
    t.updateCellFill('#eeeeee')
    expect(t.getCellStyle(0, 0).fill).toBe('#eeeeee')
    expect(t.getCellStyle(0, 1).fill).toBe('#123456')
    t.resetCustomColors()
    expect(t.getCellStyle(0, 1).fill).toBe('#eeeeee')
  })

  it('places top / bottom aligned text against the cell edges', () => {
    const t = make(1, 1, { minCellHeight: 100 })
    t.setCellTextValue(0, 0, 'x')
    t.setCellStyle([{ row: 0, col: 0 }], { verticalAlign: 'top' })
    const cell = t.getCell(0, 0)!
    const text = t.getCellText(0, 0)!
    expect(text.top - text.height / 2).toBeCloseTo(cell.top - cell.height / 2 + t.cellPadding, 0)
    t.setCellStyle([{ row: 0, col: 0 }], { verticalAlign: 'bottom' })
    expect(text.top + text.height / 2).toBeCloseTo(cell.top + cell.height / 2 - t.cellPadding, 0)
  })

  it('updates border width for every cell and the layout', () => {
    const t = make(1, 2)
    t.updateBorderWidth(4)
    t.cells.forEach((c) => expect(c.strokeWidth).toBe(4))
    expect(t.width).toBeCloseTo(204)
  })

  it('distributes column widths evenly keeping the total', () => {
    const t = make(1, 3)
    t.setColumnWidth(0, 250)
    t.distributeColumns()
    t.columnWidths.forEach((w) => expect(w).toBeCloseTo(150))
  })

  it('bakes corner scaling into column widths and font sizes', () => {
    const t = make(2, 2)
    const fontSize = t.getCellStyle(0, 0).fontSize
    t.set({ scaleX: 2, scaleY: 2 })
    t.bakeScale()
    expect(t.scaleX).toBe(1)
    expect(t.scaleY).toBe(1)
    expect(t.columnWidths).toEqual([200, 200])
    expect(t.getCellStyle(0, 0).fontSize).toBeCloseTo(fontSize * 2)
    expect(t.minCellHeight).toBe(80)
  })

  it('applies presets with a header row and stripes', () => {
    const t = make(4, 2)
    const preset = getTablePreset('ocean')
    applyTablePreset(t, preset)
    expect(t.getCellStyle(0, 0).fill).toBe(preset.header!.fill)
    expect(t.getCellStyle(0, 0).fontWeight).toBe('bold')
    expect(t.getCellStyle(1, 0).fill).toBe(preset.cellFill)
    expect(t.getCellStyle(2, 0).fill).toBe(preset.stripe)
    expect(t.getCellStyle(3, 0).fill).toBe(preset.cellFill)
    expect(t.cellStroke).toBe(preset.cellStroke)
  })
})

describe('Table hit testing', () => {
  it('finds the cell under a point', () => {
    const t = make(3, 3)
    expect(t.getCellAtPoint(cellCenter(t, 2, 1))).toEqual({ row: 2, col: 1 })
    expect(t.getCellAtPoint(new Point(-100, -100))).toBeNull()
  })

  it('finds internal borders only', () => {
    const t = make(2, 3)
    const onColBorder = new Point(t.left + 100.5, t.top + 20)
    expect(t.getBorderAtPoint(onColBorder)).toMatchObject({ type: 'col', index: 1 })
    const onOuterEdge = new Point(t.left + 0.5, t.top + 20)
    expect(t.getBorderAtPoint(onOuterEdge)).toBeNull()
  })

  it('does not report borders hidden inside a merged region', () => {
    const t = make(2, 3)
    t.mergeCells(0, 0, 0, 1)
    expect(t.getBorderAtPoint(new Point(t.left + 100.5, t.top + 20))).toBeNull()
    expect(t.getBorderAtPoint(new Point(t.left + 100.5, t.top + 60))).toMatchObject({ type: 'col', index: 1 })
  })
})

describe('Table serialization', () => {
  it('round-trips structure, content, styles and merges', async () => {
    const t = make(3, 3, { id: 'tbl-1', name: 'table' })
    t.setCellTextValue(0, 0, 'Header')
    t.setCellStyle([{ row: 0, col: 0 }], { fill: '#ff0000', fontWeight: 'bold', textAlign: 'left', fontFamily: 'Georgia' })
    t.setColumnWidth(2, 180)
    t.setRowHeight(1, 90)
    t.mergeCells(1, 1, 2, 2)
    t.updateCellStroke('#00ff00')
    t.edgeResizeMode = 'proportional'

    const json = JSON.parse(JSON.stringify(t.toObject(['id', 'name'])))
    expect(json.type).toBe('Table')
    expect(json.objects).toBeUndefined()
    expect(json.layoutManager).toBeUndefined()
    expect(json.cellData).toHaveLength(9)

    const copy = await Table.fromObject(json)
    expect(copy).toBeInstanceOf(Table)
    expect((copy as any).id).toBe('tbl-1')
    expect([copy.rows, copy.cols]).toEqual([3, 3])
    expect(copy.columnWidths).toEqual(t.columnWidths)
    expect(copy.rowHeights).toEqual(t.rowHeights)
    expect(copy.getCellTextValue(0, 0)).toBe('Header')
    expect(copy.getCellStyle(0, 0)).toEqual(t.getCellStyle(0, 0))
    expect(copy.getCell(1, 1)!._colspan).toBe(2)
    expect(copy.getCell(2, 2)!._isMerged).toBe(true)
    expect(copy.getCell(2, 2)!.visible).toBe(false)
    expect(copy.cellStroke).toBe('#00ff00')
    expect(copy.edgeResizeMode).toBe('proportional')
    expect(copy.left).toBeCloseTo(t.left)
    expect(copy.top).toBeCloseTo(t.top)
    expect(copy.width).toBeCloseTo(t.width)
    expect(copy.height).toBeCloseTo(t.height)
  })

  it('never uses a group bitmap cache, even when saved with one', async () => {
    const t = make(2, 2)
    expect(t.objectCaching).toBe(false)
    const copy = await Table.fromObject({ ...t.toObject(), objectCaching: true })
    expect(copy.objectCaching).toBe(false)
  })

  it('clones through the generic fabric clone path', async () => {
    const t = make(2, 2)
    t.setCellTextValue(1, 1, 'clone me')
    const clone = (await t.clone()) as Table
    expect(clone).toBeInstanceOf(Table)
    expect(clone.getCellTextValue(1, 1)).toBe('clone me')
  })
})

describe('helpers', () => {
  it('labels columns like a spreadsheet', () => {
    expect(columnLabel(0)).toBe('A')
    expect(columnLabel(25)).toBe('Z')
    expect(columnLabel(26)).toBe('AA')
    expect(cellLabel(4, 1)).toBe('B5')
  })

  it('parses spreadsheet TSV, including quoted fields', () => {
    expect(parseTSV('a\tb\nc\td\n')).toEqual([['a', 'b'], ['c', 'd']])
    expect(parseTSV('"multi\nline"\t"say ""hi"""')).toEqual([['multi\nline', 'say "hi"']])
    expect(parseTSV('one')).toEqual([['one']])
  })
})

describe('Table interaction', () => {
  let canvas: Canvas
  let table: Table
  let dispose: () => void
  let onCommit: ReturnType<typeof vi.fn>

  const key = (k: string, init: KeyboardEventInit = {}) => {
    const ev = new KeyboardEvent('keydown', { key: k, bubbles: true, cancelable: true, ...init })
    document.body.dispatchEvent(ev)
    return ev
  }

  const clipboardEvent = (type: 'copy' | 'cut' | 'paste', text = '') => {
    const store: Record<string, string> = { 'text/plain': text }
    const ev = new Event(type, { bubbles: true, cancelable: true }) as ClipboardEvent
    Object.defineProperty(ev, 'clipboardData', {
      value: {
        getData: (format: string) => store[format] ?? '',
        setData: (format: string, value: string) => {
          store[format] = value
        },
      },
    })
    document.body.dispatchEvent(ev)
    return { ev, store }
  }

  beforeEach(() => {
    const el = document.createElement('canvas')
    document.body.appendChild(el)
    canvas = new Canvas(el, { width: 800, height: 600, renderOnAddRemove: false })
    // The jsdom 2D context is a stub; drawing text through it is not possible.
    canvas.renderAll = () => {}
    canvas.requestRenderAll = () => {}
    table = make(3, 3)
    canvas.add(table)
    canvas.setActiveObject(table)
    onCommit = vi.fn()
    dispose = initTableInteraction(canvas, { onCommit })
  })

  afterEach(async () => {
    dispose()
    await canvas.dispose()
    document.body.innerHTML = ''
  })

  it('leaves keys to the editor while no cell is selected', () => {
    const docListener = vi.fn()
    document.addEventListener('keydown', docListener)
    key('Delete')
    expect(docListener).toHaveBeenCalled()
    document.removeEventListener('keydown', docListener)
  })

  it('clears selected cells on Delete without reaching the editor hotkeys', () => {
    const docListener = vi.fn()
    document.addEventListener('keydown', docListener)
    table.setCellTextValue(0, 0, 'x')
    table.selectCell(0, 0)
    const ev = key('Delete')
    expect(ev.defaultPrevented).toBe(true)
    expect(docListener).not.toHaveBeenCalled()
    expect(table.getCellTextValue(0, 0)).toBe('')
    expect(onCommit).toHaveBeenCalledWith(table)
    document.removeEventListener('keydown', docListener)
  })

  it('navigates with arrows, extends with shift and wraps with Tab', () => {
    table.selectCell(0, 0)
    key('ArrowRight')
    expect(table._selectedCells).toEqual([{ row: 0, col: 1 }])
    key('ArrowDown', { shiftKey: true })
    expect(table.getSelectionRange()).toEqual({ minRow: 0, maxRow: 1, minCol: 1, maxCol: 1 })
    table.selectCell(0, 2)
    key('Tab')
    expect(table._selectedCells).toEqual([{ row: 1, col: 0 }])
  })

  it('steps over merged cells when navigating', () => {
    table.mergeCells(0, 0, 0, 1)
    table.selectCell(0, 0)
    key('ArrowRight')
    expect(table._selectedCells).toEqual([{ row: 0, col: 2 }])
  })

  it('merges and unmerges with Ctrl+M / Ctrl+Shift+M', () => {
    table.selectRange({ row: 0, col: 0 }, { row: 1, col: 1 })
    key('m', { ctrlKey: true })
    expect(table.getCell(0, 0)!._colspan).toBe(2)
    key('M', { ctrlKey: true, shiftKey: true })
    expect(table.getCell(0, 0)!._colspan).toBe(1)
  })

  it('toggles bold with Ctrl+B', () => {
    table.selectCell(1, 1)
    key('b', { ctrlKey: true })
    expect(table.getCellStyle(1, 1).fontWeight).toBe('bold')
    key('b', { ctrlKey: true })
    expect(table.getCellStyle(1, 1).fontWeight).toBe('normal')
  })

  it('backs out with Escape: cells first, then the table', () => {
    table.selectCell(0, 0)
    key('Escape')
    expect(table.hasSelection).toBe(false)
    expect(canvas.getActiveObject()).toBe(table)
    key('Escape')
    expect(canvas.getActiveObject()).toBeUndefined()
  })

  it('copies selected cells as TSV and pastes them elsewhere with styles', () => {
    table.setCellTextValue(0, 0, 'a')
    table.setCellTextValue(0, 1, 'b')
    table.setCellStyle([{ row: 0, col: 0 }], { fill: '#abcdef', fontWeight: 'bold' })
    table.selectRange({ row: 0, col: 0 }, { row: 0, col: 1 })
    const { ev, store } = clipboardEvent('copy')
    expect(ev.defaultPrevented).toBe(true)
    expect(store['text/plain']).toBe('a\tb')

    table.selectCell(2, 0)
    clipboardEvent('paste', 'a\tb')
    expect(table.getCellTextValue(2, 0)).toBe('a')
    expect(table.getCellTextValue(2, 1)).toBe('b')
    expect(table.getCellStyle(2, 0).fill).toBe('#abcdef')
    expect(table.getCellStyle(2, 0).fontWeight).toBe('bold')
  })

  it('pastes external spreadsheet data and grows the table to fit', () => {
    const windowListener = vi.fn()
    window.addEventListener('paste', windowListener)
    table.selectCell(2, 2)
    clipboardEvent('paste', '1\t2\n3\t4')
    expect(windowListener).not.toHaveBeenCalled()
    expect([table.rows, table.cols]).toEqual([4, 4])
    expect(table.getCellTextValue(3, 3)).toBe('4')
    expect(table.getSelectionRange()).toEqual({ minRow: 2, maxRow: 3, minCol: 2, maxCol: 3 })
    window.removeEventListener('paste', windowListener)
  })

  it('fills every selected cell when pasting a single value', () => {
    table.selectRange({ row: 0, col: 0 }, { row: 1, col: 1 })
    clipboardEvent('paste', 'x')
    for (const [r, c] of [[0, 0], [0, 1], [1, 0], [1, 1]]) expect(table.getCellTextValue(r, c)).toBe('x')
    expect(table.getCellTextValue(2, 2)).toBe('')
  })

  it('cuts the selection', () => {
    table.setCellTextValue(1, 1, 'gone')
    table.selectCell(1, 1)
    const { store } = clipboardEvent('cut')
    expect(store['text/plain']).toBe('gone')
    expect(table.getCellTextValue(1, 1)).toBe('')
  })

  it('starts editing when typing and writes the text back on Escape', async () => {
    table.setCellTextValue(1, 0, 'old')
    table.selectCell(1, 0)
    key('n')
    const editor = canvas.getActiveObject()
    expect(editor).toBeInstanceOf(TableCellEditor)
    expect((editor as TableCellEditor).text).toBe('n')
    expect((editor as TableCellEditor).isEditing).toBe(true)

    key('Escape')
    await Promise.resolve()
    expect(canvas.getActiveObject()).toBe(table)
    expect(canvas.getObjects()).not.toContain(editor)
    expect(table.getCellTextValue(1, 0)).toBe('n')
    expect(table._selectedCells).toEqual([{ row: 1, col: 0 }])
    expect(onCommit).toHaveBeenCalledWith(table)
  })

  it('moves the editor to the next cell with Tab', async () => {
    table.selectCell(0, 0)
    key('Enter')
    const first = canvas.getActiveObject() as TableCellEditor
    first.text = 'first'
    key('Tab')
    await Promise.resolve()
    const second = canvas.getActiveObject() as TableCellEditor
    expect(second).toBeInstanceOf(TableCellEditor)
    expect(second).not.toBe(first)
    expect(second._tableEditor).toMatchObject({ row: 0, col: 1 })
    expect(table.getCellTextValue(0, 0)).toBe('first')
    // The deferred finish of the first editor must not close the second one.
    await new Promise((r) => setTimeout(r, 0))
    expect(canvas.getActiveObject()).toBe(second)
    expect(second.isEditing).toBe(true)
  })

  it('does not record history for an unchanged edit', async () => {
    table.selectCell(0, 0)
    key('Enter')
    key('Escape')
    await Promise.resolve()
    expect(onCommit).not.toHaveBeenCalled()
  })

  it('ignores keys typed into form fields', () => {
    const input = document.createElement('input')
    document.body.appendChild(input)
    table.selectCell(0, 0)
    table.setCellTextValue(0, 0, 'keep')
    input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Delete', bubbles: true, cancelable: true }))
    expect(table.getCellTextValue(0, 0)).toBe('keep')
  })

  /** Drag from one scene point to another as a pointer gesture on the active table. */
  const drag = (from: Point, to: Point) => {
    canvas.getScenePoint = (e: any) => new Point(e.clientX, e.clientY)
    const ev = (p: Point) => new MouseEvent('mousemove', { clientX: p.x, clientY: p.y })
    canvas.fire('mouse:down', { target: table, e: ev(from), alreadySelected: true } as any)
    canvas.fire('mouse:move', { e: ev(to) } as any)
    canvas.fire('mouse:up', { e: ev(to) } as any)
  }

  it('drags an inner row border to make the row above taller', () => {
    // Rows start at the minimum height; the border must still move.
    const borderY = table.top + 0.5 + 40
    drag(new Point(table.left + 150, borderY), new Point(table.left + 150, borderY + 30))
    expect(table.rowHeights[0]).toBeCloseTo(70)
    expect(table.rowHeights[1]).toBeCloseTo(40)
    expect(table.height).toBeCloseTo(151)
    expect(table.top).toBeCloseTo(60) // grows downward, top edge fixed
    expect(onCommit).toHaveBeenCalledWith(table)
  })

  it('shrinks a row by dragging up, but never below its text', () => {
    const borderY = table.top + 0.5 + 40
    drag(new Point(table.left + 150, borderY), new Point(table.left + 150, borderY - 200))
    const textNeeds = table.getCellText(0, 0)!.calcTextHeight() + table.cellPadding * 2
    expect(table.rowHeights[0]).toBeCloseTo(textNeeds)
    expect(table.rowHeights[0]).toBeLessThan(40)
  })

  it('still drags inner column borders between neighbours', () => {
    const borderX = table.left + 0.5 + 100
    drag(new Point(borderX, table.top + 20), new Point(borderX + 30, table.top + 20))
    expect(table.columnWidths[0]).toBeCloseTo(130)
    expect(table.columnWidths[1]).toBeCloseTo(70)
  })

  it('clears the cell selection when the table is deselected', () => {
    table.selectCell(0, 0)
    canvas.discardActiveObject()
    expect(table.hasSelection).toBe(false)
  })
})
