import type { ChartKind } from './types'

/** Settings groups the editor shows for a chart kind. */
export type ChartFeature =
  | 'axes'
  /** A category axis that can carry its own gridlines. */
  | 'categoryGrid'
  | 'valueRange'
  | 'stack'
  | 'orientation'
  | 'barStyle'
  | 'barWidth'
  | 'corner'
  | 'signColors'
  | 'curve'
  | 'lineWidth'
  | 'points'
  | 'area'
  | 'combo'
  | 'pie'
  | 'sweep'
  | 'trend'
  | 'bubble'
  | 'radar'
  | 'heat'
  | 'semantic'
  | 'total'
  | 'bins'
  | 'progress'
  | 'track'
  | 'thickness'
  | 'pictogram'
  | 'funnel'
  | 'sort'
  | 'values'
  | 'legend'

/**
 * How a chart reads the grid:
 * - table: categories (label column) × series (numeric columns)
 * - links: From / To text columns and a value column (flows)
 * - hierarchy: text columns are levels, the first numeric column sizes leaves
 */
export type ChartDataShape = 'table' | 'links' | 'hierarchy'

export interface ChartKindMeta {
  label: string
  /** What carries the palette: each series, each category, or fixed semantic colors. */
  colorBy: 'series' | 'category' | 'none'
  shape: ChartDataShape
  features: ChartFeature[]
  /** How the grid feeds this chart, shown above the data grid. */
  hint: string
  /** Role of each numeric column, in order. */
  roles?: string[]
  /** What numeric columns past `roles` do: repeat the last role, or go unused. */
  rolesOverflow?: 'repeat' | 'unused'
}

const CARTESIAN: ChartFeature[] = ['axes', 'categoryGrid', 'valueRange', 'values', 'legend', 'sort']
const SINGLE_VALUE = { roles: ['Value'], rolesOverflow: 'unused' as const }

export const CHART_KINDS: Record<ChartKind, ChartKindMeta> = {
  bar: {
    label: 'Bar',
    colorBy: 'series',
    shape: 'table',
    features: [...CARTESIAN, 'orientation', 'stack', 'barStyle', 'barWidth', 'corner', 'signColors'],
    hint: 'The label column names each category. Every numeric column is a series.',
  },
  line: {
    label: 'Line',
    colorBy: 'series',
    shape: 'table',
    features: [...CARTESIAN, 'curve', 'lineWidth', 'points', 'area', 'stack'],
    hint: 'The label column runs along the x-axis. Every numeric column is a line.',
  },
  combo: {
    label: 'Combo',
    colorBy: 'series',
    shape: 'table',
    features: [...CARTESIAN, 'combo', 'barWidth', 'corner', 'curve', 'lineWidth', 'points'],
    hint: 'All series share one value axis. The first series is drawn as bars and the rest as lines; switch any series under Series.',
  },
  pie: {
    label: 'Pie',
    colorBy: 'category',
    shape: 'table',
    features: ['pie', 'sweep', 'corner', 'values', 'legend', 'sort'],
    hint: 'The label column names each slice; the first numeric column sizes it.',
    ...SINGLE_VALUE,
  },
  radialBar: {
    label: 'Radial bar',
    colorBy: 'category',
    shape: 'table',
    features: ['sweep', 'track', 'thickness', 'progress', 'values', 'legend', 'sort', 'axes'],
    hint: 'Each row is a ring; the first numeric column is its value against the max.',
    ...SINGLE_VALUE,
  },
  polarBar: {
    label: 'Polar bar',
    colorBy: 'series',
    shape: 'table',
    features: ['axes', 'valueRange', 'stack', 'corner', 'values', 'legend', 'sort'],
    hint: 'Categories go around the circle; every numeric column is a series of wedges.',
  },
  scatter: {
    label: 'Scatter',
    colorBy: 'series',
    shape: 'table',
    features: ['axes', 'valueRange', 'points', 'trend', 'values', 'legend'],
    hint: 'The first numeric column is X; each further numeric column is a Y series. The label column names the points.',
    roles: ['X', 'Y'],
    rolesOverflow: 'repeat',
  },
  bubble: {
    label: 'Bubble',
    colorBy: 'category',
    shape: 'table',
    features: ['axes', 'valueRange', 'bubble', 'values', 'legend'],
    hint: 'Numeric columns are X, Y and bubble size. The label column names each bubble.',
    roles: ['X', 'Y', 'Size'],
    rolesOverflow: 'unused',
  },
  radar: {
    label: 'Radar',
    colorBy: 'series',
    shape: 'table',
    features: ['radar', 'lineWidth', 'points', 'valueRange', 'values', 'legend', 'axes'],
    hint: 'Each row is a spoke of the web. Every numeric column is one shape.',
  },
  funnel: {
    label: 'Funnel',
    colorBy: 'category',
    shape: 'table',
    features: ['funnel', 'values', 'legend', 'sort'],
    hint: 'Rows are the stages from top to bottom; the first numeric column is each stage’s value.',
    ...SINGLE_VALUE,
  },
  treemap: {
    label: 'Treemap',
    colorBy: 'category',
    shape: 'hierarchy',
    features: ['values', 'legend'],
    hint: 'Text columns are levels (e.g. Region › Country); the first numeric column sizes each tile.',
    ...SINGLE_VALUE,
  },
  sunburst: {
    label: 'Sunburst',
    colorBy: 'category',
    shape: 'hierarchy',
    features: ['values', 'pie'],
    hint: 'Text columns are rings from the centre out (e.g. Region › Country); the first numeric column sizes the outer segments.',
    ...SINGLE_VALUE,
  },
  sankey: {
    label: 'Sankey',
    colorBy: 'category',
    shape: 'links',
    features: ['values'],
    hint: 'Each row is a flow: a From column, a To column and a value. Flows cannot loop back.',
    ...SINGLE_VALUE,
  },
  chord: {
    label: 'Chord',
    colorBy: 'category',
    shape: 'links',
    features: ['values', 'legend'],
    hint: 'Each row is a connection: a From column, a To column and a value.',
    ...SINGLE_VALUE,
  },
  parallel: {
    label: 'Parallel',
    colorBy: 'category',
    shape: 'table',
    features: ['lineWidth', 'values', 'legend', 'axes'],
    hint: 'Each row is a line; every numeric column becomes a vertical axis.',
  },
  heatmap: {
    label: 'Heatmap',
    colorBy: 'none',
    shape: 'table',
    features: ['heat', 'axes', 'values', 'legend', 'valueRange'],
    hint: 'Rows and numeric columns form the grid; each cell’s value sets its shade.',
  },
  waterfall: {
    label: 'Waterfall',
    colorBy: 'none',
    shape: 'table',
    features: ['axes', 'categoryGrid', 'valueRange', 'values', 'semantic', 'total', 'barWidth', 'corner'],
    hint: 'Each row is a change (+ or −). Rows labelled “Total” or “Subtotal” show the running total.',
    roles: ['Change'],
    rolesOverflow: 'unused',
  },
  histogram: {
    label: 'Histogram',
    colorBy: 'series',
    shape: 'table',
    features: ['axes', 'bins', 'values', 'legend'],
    hint: 'Every value in the numeric columns is counted into bins. Rows need no labels.',
  },
  boxplot: {
    label: 'Box plot',
    colorBy: 'series',
    shape: 'table',
    features: ['axes', 'categoryGrid', 'valueRange', 'orientation', 'barWidth', 'values'],
    hint: 'Each numeric column is one distribution, with one observation per row.',
  },
  candlestick: {
    label: 'Candlestick',
    colorBy: 'none',
    shape: 'table',
    features: ['axes', 'categoryGrid', 'valueRange', 'semantic', 'barWidth'],
    hint: 'Numeric columns are Open, High, Low and Close. The label column is the period.',
    roles: ['Open', 'High', 'Low', 'Close'],
    rolesOverflow: 'unused',
  },
  dumbbell: {
    label: 'Dumbbell',
    colorBy: 'series',
    shape: 'table',
    features: [...CARTESIAN, 'orientation', 'points', 'lineWidth'],
    hint: 'The first two numeric columns are the two ends of each dumbbell.',
    roles: ['Start', 'End'],
    rolesOverflow: 'unused',
  },
  bullet: {
    label: 'Bullet',
    colorBy: 'series',
    shape: 'table',
    features: ['axes', 'categoryGrid', 'valueRange', 'track', 'thickness', 'values', 'sort'],
    hint: 'Numeric columns are the actual value, the target, and (optionally) the range maximum.',
    roles: ['Value', 'Target', 'Max'],
    rolesOverflow: 'unused',
  },
  gauge: {
    label: 'Gauge',
    colorBy: 'category',
    shape: 'table',
    features: ['progress', 'valueRange', 'sweep', 'track', 'thickness', 'values', 'axes'],
    hint: 'Each row is a gauge; the first numeric column is its reading between the min and the max.',
    ...SINGLE_VALUE,
  },
  progressRing: {
    label: 'Progress ring',
    colorBy: 'category',
    shape: 'table',
    features: ['progress', 'track', 'thickness', 'values'],
    hint: 'Each row is a ring; the first numeric column is its progress toward the max.',
    ...SINGLE_VALUE,
  },
  progressBar: {
    label: 'Progress bar',
    colorBy: 'category',
    shape: 'table',
    features: ['progress', 'track', 'thickness', 'corner', 'values', 'sort', 'axes'],
    hint: 'Each row is a bar; the first numeric column is its progress toward the max.',
    ...SINGLE_VALUE,
  },
  pictogram: {
    label: 'Pictogram',
    colorBy: 'category',
    shape: 'table',
    features: ['pictogram', 'progress', 'track', 'values', 'sort', 'axes'],
    hint: 'Each row is a line of icons; the first numeric column fills them against the max.',
    ...SINGLE_VALUE,
  },
}

export const kindHas = (kind: ChartKind, feature: ChartFeature) => CHART_KINDS[kind]?.features.includes(feature) ?? false

/** Role label for the i-th numeric column, or null when it plays no role. */
export const roleFor = (kind: ChartKind, index: number): string | null => {
  const meta = CHART_KINDS[kind]
  if (!meta?.roles) return null
  if (index < meta.roles.length) return meta.roles[index]
  return meta.rolesOverflow === 'repeat' ? meta.roles[meta.roles.length - 1] : 'Unused'
}

/** Role label for the i-th text column in flow / hierarchy charts. */
export const textRoleFor = (kind: ChartKind, index: number): string | null => {
  const shape = CHART_KINDS[kind]?.shape
  if (shape === 'links') return index === 0 ? 'From' : index === 1 ? 'To' : 'Unused'
  if (shape === 'hierarchy') return `Level ${index + 1}`
  return null
}
