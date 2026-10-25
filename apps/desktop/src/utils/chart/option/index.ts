import type { ChartKind, ChartSpec } from '../types'
import { buildDataset } from '../data'
import { CHART_KINDS } from '../kinds'
import { getPalette } from '../palettes'
import { type BuildSettings, type Ctx, addText, createCtx } from './context'
import { barOption, comboOption, lineOption } from './cartesian'
import { bubbleOption, boxplotOption, heatmapOption, histogramOption, scatterOption } from './stats'
import { bulletOption, candlestickOption, dumbbellOption, pictogramOption, progressBarOption, waterfallOption } from './business'
import { chordOption, gaugeOption, pieOption, polarBarOption, progressRingOption, radarOption, radialBarOption, sunburstOption } from './radial'
import { funnelOption, parallelOption, sankeyOption, treemapOption } from './flow'

export type { BuildSettings } from './context'

type Builder = (c: Ctx) => Record<string, any> | null

const BUILDERS: Record<ChartKind, Builder> = {
  bar: barOption,
  line: lineOption,
  combo: comboOption,
  pie: pieOption,
  radialBar: radialBarOption,
  polarBar: polarBarOption,
  scatter: scatterOption,
  bubble: bubbleOption,
  radar: radarOption,
  funnel: funnelOption,
  treemap: treemapOption,
  sunburst: sunburstOption,
  sankey: sankeyOption,
  chord: chordOption,
  parallel: parallelOption,
  heatmap: heatmapOption,
  waterfall: waterfallOption,
  histogram: histogramOption,
  boxplot: boxplotOption,
  candlestick: candlestickOption,
  dumbbell: dumbbellOption,
  bullet: bulletOption,
  gauge: gaugeOption,
  progressRing: progressRingOption,
  progressBar: progressBarOption,
  pictogram: pictogramOption,
}

/** What each kind needs before it can draw anything. */
const EMPTY_MESSAGE: Partial<Record<ChartKind, string>> = {
  scatter: 'Add a column of numbers for X and one for Y.',
  bubble: 'Add numeric columns for X, Y and bubble size.',
  radar: 'Radar charts need at least three rows.',
  candlestick: 'Add Open, High, Low and Close columns.',
  dumbbell: 'Add two numeric columns: the start and end values.',
  treemap: 'Add a text column of names and a numeric column of sizes.',
  sunburst: 'Add text columns for each level and a numeric column of sizes.',
  sankey: 'Add From and To text columns and a numeric value column.',
  chord: 'Add From and To text columns and a numeric value column.',
  parallel: 'Parallel coordinates need at least two numeric columns.',
}

/** The spec as a kind reads it: parallel coordinates draw one line per row. */
export const effectiveSpec = (spec: ChartSpec): ChartSpec =>
  spec.kind === 'parallel' ? { ...spec, selection: { ...spec.selection, seriesInRows: true } } : spec

const messageOption = (c: Ctx, text: string) => {
  c.graphics = []
  if (!c.minimal) {
    addText(c, c.width / 2, c.height / 2, text, {
      size: c.fontSize,
      color: c.muted,
      align: 'center',
      maxWidth: c.width * 0.9,
    })
  }
  return {}
}

/** Turn a chart spec into an ECharts option for a chart drawn at the given size. */
export const buildChartOption = (spec: ChartSpec, settings: BuildSettings): Record<string, any> => {
  const meta = CHART_KINDS[spec.kind] ?? CHART_KINDS.bar
  const effective = effectiveSpec(spec)
  const ds = buildDataset(effective, { colorByCategory: meta.colorBy === 'category' })
  const c = createCtx(effective, ds, settings)

  let body: Record<string, any> | null
  if (meta.shape === 'table' && (!ds.series.length || !ds.categories.length)) {
    body = messageOption(c, 'Type numbers into the data table to draw the chart.')
  } else {
    try {
      body = BUILDERS[spec.kind](c)
      if (body && typeof body.message === 'string') body = messageOption(c, body.message)
      if (!body) body = messageOption(c, EMPTY_MESSAGE[spec.kind] ?? 'Type numbers into the data table to draw the chart.')
    } catch (err) {
      console.warn('Chart option failed:', err)
      body = messageOption(c, `This data can’t be drawn as a ${meta.label.toLowerCase()} chart.`)
    }
  }

  return {
    animation: false,
    backgroundColor: 'transparent',
    color: getPalette(spec.options.palette).colors,
    textStyle: { fontFamily: c.family, color: c.ink },
    ...body,
    graphic: c.graphics,
  }
}
