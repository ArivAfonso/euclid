import { reactive } from 'vue'
import type { Chart } from '@/extension/chart'
import type { ChartData, ChartSpec } from '@/utils/chart/types'
import { createChartSpec } from '@/utils/chart/create'
import { DEFAULT_PRESET_ID } from '@/utils/chart/presets'
import { cloneSpec } from '@/utils/chart/spec'
import useHandleCreate from './useHandleCreate'

export type ChartEditorAction = 'paste' | 'upload' | null

interface ChartEditorState {
  open: boolean
  mode: 'create' | 'edit'
  /** Chart being edited (edit mode). */
  chartId: string | null
  /** Spec the editor starts from; the editor works on its own copy. */
  spec: ChartSpec | null
  /** Size of the chart on the page, in px. */
  size: { width: number; height: number }
  /** Something to do as soon as the editor opens. */
  action: ChartEditorAction
  /** Bumped on every open so the editor re-initialises. */
  session: number
}

const state = reactive<ChartEditorState>({
  open: false,
  mode: 'create',
  chartId: null,
  spec: null,
  size: { width: 648, height: 486 },
  action: null,
  session: 0,
})

/** The one chart editor dialog, shared by the left module and the right panel. */
export default function useChartEditor() {
  const openCreate = (opts: { presetId?: string; data?: ChartData; action?: ChartEditorAction } = {}) => {
    const { defaultChartSize } = useHandleCreate()
    const size = defaultChartSize()
    state.mode = 'create'
    state.chartId = null
    state.size = size
    state.spec = createChartSpec(opts.presetId ?? DEFAULT_PRESET_ID, { data: opts.data, width: size.width })
    state.action = opts.action ?? null
    state.session++
    state.open = true
  }

  const openEdit = (chart: Chart, action: ChartEditorAction = null) => {
    state.mode = 'edit'
    state.chartId = (chart as any).id ?? null
    state.size = { width: chart.width * chart.scaleX, height: chart.height * chart.scaleY }
    state.spec = cloneSpec(chart.chart)
    state.action = action
    state.session++
    state.open = true
  }

  const close = () => {
    state.open = false
  }

  return { state, openCreate, openEdit, close }
}
