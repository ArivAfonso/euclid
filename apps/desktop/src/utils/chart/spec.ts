import type { ChartData, ChartKind, ChartOptions, ChartSpec } from './types'
import { DEFAULT_NUMBER_FORMAT } from './format'
import { DEFAULT_PALETTE_ID } from './palettes'
import { DEFAULT_SELECTION, columnCount, normalizeData } from './data'
import { CHART_KINDS } from './kinds'

export const DEFAULT_CHART_OPTIONS: ChartOptions = {
  palette: DEFAULT_PALETTE_ID,
  colors: {},
  background: '',
  backgroundRadius: 0,
  padding: 16,
  fontFamily: 'Roboto',
  fontSize: 14,
  textColor: '#52514e',

  title: '',
  subtitle: '',
  titleSize: 22,
  titleAlign: 'left',
  titleColor: '',
  titleBold: true,
  titleItalic: false,
  titleUnderline: false,

  showLegend: true,
  legendPosition: 'top',
  legendMarker: 'auto',
  legendMarkerSize: 0,
  legendFontSize: 0,
  legendColor: '',
  legendBold: false,
  legendItalic: false,
  legendUnderline: false,

  showCategoryAxis: true,
  showValueAxis: true,
  showGrid: true,
  showCategoryGrid: false,
  showAxisLine: true,
  gridColor: '#e1e0d9',
  categoryAxisTitle: '',
  valueAxisTitle: '',
  axisTitleColor: '',
  valueMin: null,
  valueMax: null,
  tickCount: 5,
  labelRotation: -1,

  showValues: false,
  numberFormat: { ...DEFAULT_NUMBER_FORMAT },
  sort: 'none',

  orientation: 'vertical',
  stack: 'none',
  barStyle: 'bar',
  barWidth: 0.7,
  cornerRadius: 4,
  signColors: false,
  mirror: false,

  curve: 'linear',
  lineWidth: 2,
  showPoints: true,
  pointSize: 8,
  dashed: false,
  area: false,
  areaOpacity: 0.12,

  seriesTypes: {},

  innerRadius: 0,
  startAngle: 0,
  sweep: 360,
  rose: false,
  sliceGap: 2,
  pieLabels: 'percent',
  pieLabelPosition: 'outside',
  showCenterTotal: false,

  trendline: false,
  bubbleMaxSize: 40,

  radarFill: true,
  radarShape: 'polygon',

  heatColor: '#2a78d6',

  positiveColor: '#1baf7a',
  negativeColor: '#e34948',
  totalColor: '#2a78d6',
  showTotal: true,

  bins: 0,

  progressMax: 100,
  trackColor: '#e9e8e3',
  thickness: 0.2,
  pictogramIcon: 'person',
  pictogramCount: 10,

  funnelShape: 'funnel',
}

/** Option keys measured in px; they scale with the chart. */
export const SIZE_KEYS: (keyof ChartOptions)[] = [
  'padding',
  'fontSize',
  'titleSize',
  'backgroundRadius',
  'cornerRadius',
  'lineWidth',
  'pointSize',
  'sliceGap',
  'bubbleMaxSize',
  'legendMarkerSize',
  'legendFontSize',
]

/** Sizes that read well on a chart `width` px wide. */
export const sizedOptions = (width: number): Partial<ChartOptions> => {
  const font = Math.max(9, Math.min(48, Math.round(width / 42)))
  return {
    fontSize: font,
    titleSize: Math.round(font * 1.6),
    padding: Math.round(font * 1.1),
    lineWidth: Math.max(2, Math.round(font / 7)),
    pointSize: Math.max(6, Math.round(font * 0.55)),
    cornerRadius: Math.max(2, Math.round(font / 3.5)),
    sliceGap: Math.max(1, Math.round(font / 7)),
    bubbleMaxSize: Math.round(Math.max(16, width / 14)),
  }
}

/** Multiply every px size (used when the chart is resized from a corner). */
export const scaleOptions = (options: ChartOptions, factor: number): ChartOptions => {
  if (!Number.isFinite(factor) || factor <= 0 || factor === 1) return options
  const next: Record<string, unknown> = { ...options }
  const canBeZero = new Set<keyof ChartOptions>(['sliceGap', 'backgroundRadius', 'padding', 'cornerRadius', 'legendMarkerSize', 'legendFontSize'])
  for (const key of SIZE_KEYS) {
    const value = Number(next[key]) || 0
    next[key] = Math.max(canBeZero.has(key) ? 0 : 1, Math.round(value * factor * 100) / 100)
  }
  return next as unknown as ChartOptions
}

const isPlainObject = (v: unknown): v is Record<string, any> => !!v && typeof v === 'object' && !Array.isArray(v)

/** Fill gaps in stored / partial specs so older charts keep working. */
export const normalizeSpec = (raw: Partial<ChartSpec> | undefined | null): ChartSpec => {
  const kind: ChartKind = raw?.kind && raw.kind in CHART_KINDS ? raw.kind : 'bar'
  const data: ChartData = normalizeData(raw?.data)
  const options: ChartOptions = {
    ...DEFAULT_CHART_OPTIONS,
    ...(isPlainObject(raw?.options) ? raw!.options : {}),
  } as ChartOptions
  options.numberFormat = { ...DEFAULT_NUMBER_FORMAT, ...(isPlainObject(raw?.options?.numberFormat) ? raw!.options!.numberFormat : {}) }
  options.colors = isPlainObject(options.colors) ? { ...options.colors } : {}
  options.seriesTypes = isPlainObject(options.seriesTypes) ? { ...options.seriesTypes } : {}
  const sel: Record<string, any> = isPlainObject(raw?.selection) ? raw!.selection : {}
  const width = columnCount(data)
  const labelColumn = Number.isInteger(sel.labelColumn) ? Math.min(width - 1, Math.max(-1, sel.labelColumn)) : DEFAULT_SELECTION.labelColumn
  return {
    version: 1,
    kind,
    preset: typeof raw?.preset === 'string' ? raw.preset : kind,
    data,
    selection: {
      labelColumn,
      excludedColumns: Array.isArray(sel.excludedColumns) ? sel.excludedColumns.filter(Number.isInteger) : [],
      excludedRows: Array.isArray(sel.excludedRows) ? sel.excludedRows.filter(Number.isInteger) : [],
      seriesInRows: !!sel.seriesInRows,
    },
    options,
  }
}

export const cloneSpec = (spec: ChartSpec): ChartSpec => JSON.parse(JSON.stringify(spec))
