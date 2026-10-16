import { controlsUtils, type TransformActionHandler } from 'fabric'
import { defaultControls } from '@/app/fabricControls'
import type { TControlSet } from '@/types/fabric'
import type { Table } from './Table'

const { wrapWithFixedAnchor, getLocalPoint } = controlsUtils

/**
 * Side handles resize the outer column/row (or every column/row in
 * 'proportional' mode) instead of scaling the table and its text.
 */
function createEdgeResizeHandler(edge: 'left' | 'right' | 'top' | 'bottom'): TransformActionHandler {
  const isHorizontal = edge === 'left' || edge === 'right'

  return (_eventData, transform, x, y) => {
    const table = transform.target as Table
    const strategy = table.strategy
    if (!strategy) return false
    const localPoint = getLocalPoint(transform, transform.originX, transform.originY, x, y)

    if (isHorizontal) {
      const spacing = table.cellSpacing * (table.cols - 1)
      const contentWidth = Math.abs(localPoint.x) / table.scaleX - spacing - table.cellStrokeWidth

      if (table.edgeResizeMode === 'proportional') {
        const oldTotal = table.columnWidths.reduce((s, w) => s + w, 0)
        const scale = contentWidth / oldTotal
        const newWidths = table.columnWidths.map((w) => Math.max(table.minCellWidth, w * scale))
        const changed = newWidths.some((w, i) => w !== table.columnWidths[i])
        strategy.columnWidths = newWidths
        table.triggerLayout()
        return changed
      }

      const col = edge === 'left' ? 0 : table.cols - 1
      const otherColsWidth = table.columnWidths.reduce((s, w, i) => (i === col ? s : s + w), 0)
      const newWidth = Math.max(table.minCellWidth, contentWidth - otherColsWidth)
      const changed = table.columnWidths[col] !== newWidth
      strategy.columnWidths[col] = newWidth
      table.triggerLayout()
      return changed
    }

    const spacing = table.cellSpacing * (table.rows - 1)
    const contentHeight = Math.abs(localPoint.y) / table.scaleY - spacing - table.cellStrokeWidth

    if (table.edgeResizeMode === 'proportional') {
      const oldTotal = table.rowHeights.reduce((s, h) => s + h, 0)
      const scale = contentHeight / oldTotal
      const newHeights = table.rowHeights.map((h, i) => Math.max(table.getRowContentMinHeight(i), h * scale))
      const changed = newHeights.some((h, i) => h !== table.rowHeights[i])
      strategy.rowHeights = [...newHeights]
      strategy.manualRowHeights = [...newHeights]
      table.triggerLayout()
      return changed
    }

    const row = edge === 'top' ? 0 : table.rows - 1
    const otherRowsHeight = table.rowHeights.reduce((s, h, i) => (i === row ? s : s + h), 0)
    const newHeight = Math.max(table.getRowContentMinHeight(row), contentHeight - otherRowsHeight)
    const changed = table.rowHeights[row] !== newHeight
    strategy.rowHeights[row] = newHeight
    strategy.manualRowHeights[row] = newHeight
    table.triggerLayout()
    return changed
  }
}

export function createTableControls(): TControlSet {
  const controls = defaultControls()
  const edges: Record<'ml' | 'mr' | 'mt' | 'mb', 'left' | 'right' | 'top' | 'bottom'> = {
    ml: 'left',
    mr: 'right',
    mt: 'top',
    mb: 'bottom',
  }
  ;(Object.keys(edges) as (keyof typeof edges)[]).forEach((key) => {
    const control = controls[key]
    if (!control) return
    control.actionHandler = wrapWithFixedAnchor(createEdgeResizeHandler(edges[key]))
    control.actionName = 'resizing'
    control.cursorStyleHandler = controlsUtils.scaleSkewCursorStyleHandler
  })
  return controls
}
