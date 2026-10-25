import type { ChartData, ChartOptions, ChartSpec } from './types'
import { DEFAULT_SELECTION } from './data'
import { getPreset } from './presets'
import { DEFAULT_CHART_OPTIONS, normalizeSpec, sizedOptions } from './spec'

/** Options a chart type decides; everything else (theme, text, format) is the user's. */
const STRUCTURAL_KEYS: (keyof ChartOptions)[] = [
  'orientation', 'stack', 'barStyle', 'barWidth', 'cornerRadius', 'signColors', 'mirror', 'sort',
  'curve', 'dashed', 'showPoints', 'area', 'areaOpacity',
  'innerRadius', 'showCenterTotal', 'pieLabels', 'startAngle', 'sweep', 'rose',
  'radarFill', 'radarShape', 'trendline', 'progressMax', 'pictogramCount', 'funnelShape', 'showValues',
  'showCategoryAxis', 'showValueAxis', 'showGrid', 'showCategoryGrid', 'showAxisLine',
]

/** A new chart spec from a catalogue entry, sized for a chart `width` px wide. */
export const createChartSpec = (
  presetId: string,
  opts: { data?: ChartData; width?: number; fontFamily?: string } = {},
): ChartSpec => {
  const preset = getPreset(presetId)
  return normalizeSpec({
    kind: preset.kind,
    preset: preset.id,
    data: opts.data ?? preset.sample(),
    selection: { ...DEFAULT_SELECTION, ...(opts.data ? {} : preset.selection) },
    options: {
      ...DEFAULT_CHART_OPTIONS,
      ...sizedOptions(opts.width ?? 648),
      ...(opts.fontFamily ? { fontFamily: opts.fontFamily } : {}),
      ...preset.options,
      numberFormat: { ...DEFAULT_CHART_OPTIONS.numberFormat, ...preset.options?.numberFormat },
    },
  })
}

/**
 * Change the chart type but keep the data, data selection and theme. The
 * previous type's structural settings are reset before the new type's apply.
 */
export const switchChartPreset = (spec: ChartSpec, presetId: string, width = 648): ChartSpec => {
  const preset = getPreset(presetId)
  const base: Record<string, unknown> = { ...DEFAULT_CHART_OPTIONS, ...sizedOptions(width) }
  const options: Record<string, unknown> = { ...spec.options }
  for (const key of STRUCTURAL_KEYS) options[key] = base[key]
  // Keep the user's rounding when it was a plain size (not a preset's pill shape).
  if (spec.options.cornerRadius < 100) options.cornerRadius = spec.options.cornerRadius
  Object.assign(options, preset.options ?? {})
  if (preset.options?.numberFormat) options.numberFormat = { ...spec.options.numberFormat, ...preset.options.numberFormat }
  return normalizeSpec({ ...spec, kind: preset.kind, preset: preset.id, options: options as unknown as ChartOptions })
}

/** Whether `data` is still exactly a preset's example data. */
export const isPresetSample = (data: ChartData, presetId: string): boolean => {
  const sample = getPreset(presetId).sample()
  return JSON.stringify(sample) === JSON.stringify({ headers: data.headers, rows: data.rows })
}
