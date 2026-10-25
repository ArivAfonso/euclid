import { Chart } from '@/extension/chart'
import { propertiesToInclude } from '@/configs/canvas'
import { useTemplatesStore } from '@/store'
import { SnapshotType } from '@/types/history'
import type { ChartSpec } from '@/utils/chart/types'
import useCanvas from '@/views/Canvas/useCanvas'
import useHistorySnapshot from './useHistorySnapshot'

/** Find a chart on the current page by id (also inside groups). */
export const findChart = (id: string | null | undefined): Chart | null => {
  if (!id) return null
  const [canvas] = useCanvas()
  if (!canvas) return null
  const search = (objects: any[]): Chart | null => {
    for (const obj of objects) {
      if (obj instanceof Chart && obj.id === id) return obj
      if (Array.isArray(obj?._objects)) {
        const found = search(obj._objects)
        if (found) return found
      }
    }
    return null
  }
  return search(canvas.getObjects())
}

/**
 * Record a chart edit in the history. The active chart goes through the
 * regular object:modified flow; otherwise its page-level object is snapshotted.
 */
export const commitChartChange = (chart: Chart) => {
  const [canvas] = useCanvas()
  if (!canvas) return
  chart.setCoords()
  canvas.requestRenderAll()
  if (canvas.getActiveObject() === chart) {
    canvas.fire('object:modified', { target: chart } as any)
    return
  }
  let top: any = chart
  while (top.group && top.group !== canvas) top = top.group
  const index = canvas._objects.indexOf(top)
  if (index === -1) return
  const { addHistorySnapshot } = useHistorySnapshot()
  addHistorySnapshot({
    type: SnapshotType.MODIFY,
    index,
    target: top.toObject(propertiesToInclude),
    tid: useTemplatesStore().templateId,
  })
}

/** Apply a new spec to a chart and record it. */
export const applyChartSpec = (chart: Chart, spec: ChartSpec, record = true) => {
  chart.setChart(spec)
  const [canvas] = useCanvas()
  canvas?.requestRenderAll()
  if (record) commitChartChange(chart)
}
