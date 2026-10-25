import type { ChartData, ChartDataSelection, ChartKind, ChartOptions } from './types'

export type ChartGroup = 'column' | 'bar' | 'line' | 'area' | 'pie' | 'scatter' | 'distribution' | 'flow' | 'business' | 'progress'

export const CHART_GROUPS: { id: ChartGroup; label: string }[] = [
  { id: 'column', label: 'Column' },
  { id: 'bar', label: 'Bar' },
  { id: 'line', label: 'Line' },
  { id: 'area', label: 'Area' },
  { id: 'pie', label: 'Pie & radial' },
  { id: 'scatter', label: 'Scatter' },
  { id: 'distribution', label: 'Distribution' },
  { id: 'flow', label: 'Flow & hierarchy' },
  { id: 'business', label: 'Business' },
  { id: 'progress', label: 'Progress & KPI' },
]

export interface ChartPreset {
  id: string
  name: string
  group: ChartGroup
  kind: ChartKind
  description: string
  options?: Partial<ChartOptions>
  selection?: Partial<ChartDataSelection>
  /** Example data in the shape this chart reads. */
  sample: () => ChartData
  keywords?: string[]
}

const table = (headers: string[], rows: (string | number)[][]): ChartData => ({
  headers,
  rows: rows.map((r) => r.map((v) => `${v}`)),
})

// ─── Sample data ───

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun']

const revenue = () => table(['Month', 'Revenue'], [
  ['Jan', 42], ['Feb', 58], ['Mar', 51], ['Apr', 76], ['May', 88], ['Jun', 95],
])

const mrr = () => table(['Months', 'MRR Current', 'MRR Previous'], [
  ['January', 90, 70], ['February', 220, 200], ['March', 380, 100], ['April', 185, 355], ['May', 310, 200],
])

const products = () => table(['Quarter', 'Product A', 'Product B', 'Product C'], [
  ['Q1', 120, 80, 45], ['Q2', 150, 95, 60], ['Q3', 170, 110, 70], ['Q4', 210, 130, 95],
])

const regions = () => table(['Region', 'Sales'], [
  ['North America', 482], ['Europe', 391], ['Asia Pacific', 344], ['Latin America', 168], ['Middle East', 121], ['Africa', 87],
])

const regionsYears = () => table(['Region', '2024', '2025'], [
  ['North America', 410, 482], ['Europe', 365, 391], ['Asia Pacific', 280, 344], ['Latin America', 150, 168], ['Africa', 70, 87],
])

const devices = () => table(['Month', 'Mobile', 'Desktop', 'Tablet'], MONTHS.map((m, i) => [
  m, 320 + i * 42 + (i % 2) * 15, 280 + i * 12 - (i % 3) * 10, 90 + i * 6,
]))

const traffic = () => table(['Channel', 'Share'], [
  ['Direct', 38], ['Organic search', 27], ['Social', 18], ['Email', 11], ['Referral', 6],
])

const sentiment = () => table(['Team', 'Net change'], [
  ['Design', 18], ['Engineering', 12], ['Support', -7], ['Sales', 5], ['Finance', -12], ['Marketing', 9],
])

const population = () => table(['Age', 'Male', 'Female'], [
  ['80+', 2.1, 3.0], ['70–79', 3.9, 4.6], ['60–69', 5.8, 6.2], ['50–59', 6.6, 6.7], ['40–49', 6.4, 6.3],
  ['30–39', 6.9, 6.8], ['20–29', 6.7, 6.4], ['10–19', 6.2, 5.9], ['0–9', 5.9, 5.6],
])

const visitors = () => table(['Week', 'Visitors'], [
  ['W1', 1200], ['W2', 1350], ['W3', 1280], ['W4', 1520], ['W5', 1490], ['W6', 1710], ['W7', 1660], ['W8', 1890],
])

const price = () => table(['Month', 'Price'], MONTHS.map((m, i) => [m, [19, 19, 24, 24, 29, 27][i]]))

const adSpend = () => table(['Campaign', 'Ad spend', 'Revenue'], [
  ['A', 12, 38], ['B', 18, 52], ['C', 25, 61], ['D', 31, 82], ['E', 9, 24], ['F', 42, 101],
  ['G', 36, 88], ['H', 15, 47], ['I', 28, 70], ['J', 47, 118], ['K', 21, 49], ['L', 39, 95],
])

const countries = () => table(['Country', 'GDP per capita (k$)', 'Life expectancy', 'Population (M)'], [
  ['Japan', 34, 84.5, 124], ['Germany', 52, 81.0, 84], ['Brazil', 9, 75.9, 216], ['India', 2.5, 70.8, 1428],
  ['Nigeria', 2.2, 53.9, 224], ['Australia', 65, 83.2, 27], ['Mexico', 11, 75.0, 129],
])

const skills = () => table(['Skill', 'Alex', 'Sam'], [
  ['Speed', 82, 64], ['Power', 58, 88], ['Defense', 70, 75], ['Stamina', 90, 62], ['Technique', 66, 81], ['Agility', 78, 55],
])

const funnel = () => table(['Stage', 'Users'], [
  ['Visitors', 12000], ['Sign-ups', 5400], ['Activated', 3100], ['Trial', 1800], ['Paid', 720],
])

const budget = () => table(['Department', 'Team', 'Budget'], [
  ['Engineering', 'Platform', 420], ['Engineering', 'Mobile', 260], ['Engineering', 'Data', 180],
  ['Marketing', 'Brand', 210], ['Marketing', 'Growth', 160], ['Sales', 'Enterprise', 240],
  ['Sales', 'SMB', 130], ['Operations', 'Support', 120], ['Operations', 'Finance', 90],
])

const activity = () => table(['Day', '9am', '11am', '1pm', '3pm', '5pm', '7pm'], [
  ['Mon', 12, 34, 28, 41, 22, 8], ['Tue', 18, 45, 38, 52, 30, 11], ['Wed', 22, 51, 47, 58, 34, 14],
  ['Thu', 16, 42, 40, 49, 29, 12], ['Fri', 10, 30, 26, 33, 41, 25],
])

const profitBridge = () => table(['Item', 'Change'], [
  ['Starting revenue', 500], ['New customers', 180], ['Upsells', 90], ['Churn', -120], ['Subtotal', ''],
  ['Refunds', -40], ['Price change', 35],
])

const responseTimes = () => table(['Response time (ms)'], [
  [212], [245], [198], [267], [301], [233], [189], [256], [278], [224], [241], [295], [207], [219], [262],
  [248], [231], [284], [199], [273], [226], [252], [238], [319], [205], [244], [268], [229], [257], [236],
  [214], [289], [247], [222], [263], [241], [251], [195], [276], [233], [258], [227], [342], [249], [237],
])

const scores = () => table(['Student', 'Class A', 'Class B', 'Class C'], [
  ['1', 72, 65, 81], ['2', 85, 70, 77], ['3', 64, 58, 90], ['4', 91, 74, 84], ['5', 78, 66, 79],
  ['6', 69, 81, 88], ['7', 88, 62, 72], ['8', 75, 69, 95], ['9', 82, 71, 83], ['10', 59, 77, 86],
  ['11', 94, 60, 80], ['12', 71, 68, 91], ['13', 80, 99, 76], ['14', 67, 64, 87], ['15', 86, 73, 82],
])

const stock = () => table(['Day', 'Open', 'High', 'Low', 'Close'], [
  ['Mon', 102, 108, 99, 106], ['Tue', 106, 111, 104, 105], ['Wed', 105, 107, 98, 99], ['Thu', 99, 104, 96, 103],
  ['Fri', 103, 112, 102, 111], ['Mon', 111, 115, 108, 109], ['Tue', 109, 110, 101, 102], ['Wed', 102, 109, 100, 108],
])

const kpis = () => table(['Metric', 'Actual', 'Target', 'Max'], [
  ['Revenue', 82, 90, 100], ['Profit', 67, 60, 100], ['New customers', 91, 85, 100], ['Satisfaction', 74, 80, 100],
])

const goals = () => table(['Goal', 'Progress'], [
  ['Design', 80], ['Build', 55], ['Launch', 25],
])

const satisfaction = () => table(['Metric', 'Score'], [['Customer satisfaction', 78]])

const survey = () => table(['Answer', 'Out of 10'], [
  ['Work remotely', 7], ['Hybrid', 2], ['In the office', 1],
])

const conversion = () => table(['Channel', 'Conversion %'], [
  ['Email', 68], ['Search', 52], ['Social', 37], ['Display', 21],
])

const target = () => table(['Month', 'Revenue', 'Target'], [
  ['Jan', 42, 45], ['Feb', 58, 50], ['Mar', 51, 55], ['Apr', 76, 60], ['May', 88, 70], ['Jun', 95, 80],
])

const wind = () => table(['Direction', 'Calm', 'Breeze', 'Gale'], [
  ['N', 12, 8, 3], ['NE', 9, 6, 2], ['E', 14, 10, 4], ['SE', 8, 5, 2], ['S', 16, 11, 5], ['SW', 11, 9, 3], ['W', 13, 7, 2], ['NW', 7, 4, 1],
])

const energy = () => table(['From', 'To', 'TWh'], [
  ['Coal', 'Electricity', 120], ['Gas', 'Electricity', 90], ['Solar', 'Electricity', 45], ['Wind', 'Electricity', 60],
  ['Gas', 'Heating', 70], ['Electricity', 'Homes', 130], ['Electricity', 'Industry', 150], ['Electricity', 'Losses', 35],
  ['Heating', 'Homes', 70],
])

const migration = () => table(['From', 'To', 'People (k)'], [
  ['Europe', 'Americas', 40], ['Americas', 'Europe', 25], ['Asia', 'Europe', 55], ['Asia', 'Americas', 60],
  ['Africa', 'Europe', 35], ['Europe', 'Asia', 15], ['Americas', 'Asia', 20], ['Africa', 'Asia', 12],
])

const cars = () => table(['Model', 'Price (k$)', 'Range (km)', 'Seats', 'Rating'], [
  ['Model A', 42, 510, 5, 4.4], ['Model B', 35, 420, 5, 4.1], ['Model C', 58, 610, 7, 4.6], ['Model D', 29, 350, 4, 3.8], ['Model E', 47, 480, 5, 4.2],
])

// ─── Catalogue ───

export const CHART_PRESETS: ChartPreset[] = [
  // Column
  { id: 'column', name: 'Column', group: 'column', kind: 'bar', description: 'Compare values across categories.', sample: revenue },
  { id: 'column-grouped', name: 'Grouped column', group: 'column', kind: 'bar', description: 'Several series side by side.', sample: mrr },
  { id: 'column-stacked', name: 'Stacked column', group: 'column', kind: 'bar', description: 'Parts adding up to a total.', options: { stack: 'stacked' }, sample: products },
  { id: 'column-percent', name: '100% stacked column', group: 'column', kind: 'bar', description: 'Share of each part per category.', options: { stack: 'percent' }, sample: products },
  { id: 'column-rounded', name: 'Rounded column', group: 'column', kind: 'bar', description: 'Pill-shaped columns.', options: { cornerRadius: 999, barWidth: 0.55 }, sample: revenue },
  { id: 'column-lollipop', name: 'Lollipop', group: 'column', kind: 'bar', description: 'A stick and a dot per value.', options: { barStyle: 'lollipop' }, sample: revenue },
  { id: 'column-diverging', name: 'Diverging column', group: 'column', kind: 'bar', description: 'Gains and losses either side of zero.', options: { signColors: true }, sample: sentiment },

  // Bar
  { id: 'bar', name: 'Bar', group: 'bar', kind: 'bar', description: 'Horizontal bars for long labels.', options: { orientation: 'horizontal', sort: 'desc' }, sample: regions },
  { id: 'bar-grouped', name: 'Grouped bar', group: 'bar', kind: 'bar', description: 'Two periods side by side.', options: { orientation: 'horizontal' }, sample: regionsYears },
  { id: 'bar-stacked', name: 'Stacked bar', group: 'bar', kind: 'bar', description: 'Parts of a whole, horizontally.', options: { orientation: 'horizontal', stack: 'stacked' }, sample: products },
  { id: 'bar-percent', name: '100% stacked bar', group: 'bar', kind: 'bar', description: 'Shares that add to 100%.', options: { orientation: 'horizontal', stack: 'percent' }, sample: products },
  { id: 'bar-lollipop', name: 'Horizontal lollipop', group: 'bar', kind: 'bar', description: 'Lollipops for ranked lists.', options: { orientation: 'horizontal', barStyle: 'lollipop', sort: 'desc' }, sample: regions },
  { id: 'dot-plot', name: 'Dot plot', group: 'bar', kind: 'bar', description: 'Dots for each series on one line.', options: { orientation: 'horizontal', barStyle: 'dot' }, sample: regionsYears },
  { id: 'bar-diverging', name: 'Diverging bar', group: 'bar', kind: 'bar', description: 'Positive and negative change.', options: { orientation: 'horizontal', signColors: true, sort: 'desc' }, sample: sentiment },
  { id: 'population-pyramid', name: 'Population pyramid', group: 'bar', kind: 'bar', description: 'Two groups mirrored around the axis.', options: { orientation: 'horizontal', stack: 'stacked', mirror: true, barWidth: 0.9, numberFormat: { prefix: '', suffix: '%', decimals: -1, thousands: true, compact: false } }, sample: population },
  { id: 'dumbbell', name: 'Dumbbell', group: 'bar', kind: 'dumbbell', description: 'Change between two points.', options: { orientation: 'horizontal' }, sample: regionsYears },
  { id: 'bullet', name: 'Bullet', group: 'bar', kind: 'bullet', description: 'Actual vs target with ranges.', sample: kpis },

  // Line
  { id: 'line', name: 'Line', group: 'line', kind: 'line', description: 'Trends over time.', sample: mrr },
  { id: 'line-smooth', name: 'Smooth line', group: 'line', kind: 'line', description: 'Curved trend lines.', options: { curve: 'smooth' }, sample: mrr },
  { id: 'line-step', name: 'Step line', group: 'line', kind: 'line', description: 'Values that change in steps.', options: { curve: 'step' }, sample: price },
  { id: 'line-dashed', name: 'Dashed line', group: 'line', kind: 'line', description: 'Forecasts and projections.', options: { dashed: true, showPoints: false }, sample: devices },
  { id: 'sparkline', name: 'Sparkline', group: 'line', kind: 'line', description: 'A compact trend with no axes.', options: { showCategoryAxis: false, showValueAxis: false, showGrid: false, showAxisLine: false, showPoints: false, area: true, curve: 'smooth', showLegend: false }, sample: visitors },
  { id: 'combo', name: 'Column + line', group: 'line', kind: 'combo', description: 'Bars and lines on one axis.', sample: target },

  // Area
  { id: 'area', name: 'Area', group: 'area', kind: 'line', description: 'Volume over time.', options: { area: true, areaOpacity: 0.18, showPoints: false }, sample: visitors },
  { id: 'area-smooth', name: 'Smooth area', group: 'area', kind: 'line', description: 'Soft curves with a fill.', options: { area: true, curve: 'smooth', areaOpacity: 0.18, showPoints: false }, sample: mrr },
  { id: 'area-stacked', name: 'Stacked area', group: 'area', kind: 'line', description: 'Totals built from parts.', options: { area: true, stack: 'stacked', areaOpacity: 0.55, showPoints: false }, sample: devices },
  { id: 'area-percent', name: '100% stacked area', group: 'area', kind: 'line', description: 'How the mix changes over time.', options: { area: true, stack: 'percent', areaOpacity: 0.7, showPoints: false }, sample: devices },
  { id: 'area-step', name: 'Step area', group: 'area', kind: 'line', description: 'Stepped values with a fill.', options: { area: true, curve: 'step', areaOpacity: 0.2, showPoints: false }, sample: price },

  // Pie & radial
  { id: 'pie', name: 'Pie', group: 'pie', kind: 'pie', description: 'Parts of a whole.', sample: traffic },
  { id: 'donut', name: 'Donut', group: 'pie', kind: 'pie', description: 'A pie with a hole.', options: { innerRadius: 0.6 }, sample: traffic },
  { id: 'donut-total', name: 'Donut with total', group: 'pie', kind: 'pie', description: 'Total shown in the centre.', options: { innerRadius: 0.62, showCenterTotal: true, pieLabels: 'none' }, sample: traffic },
  { id: 'semi-donut', name: 'Half donut', group: 'pie', kind: 'pie', description: 'A semicircle of parts.', options: { innerRadius: 0.55, startAngle: -90, sweep: 180 }, sample: traffic },
  { id: 'rose', name: 'Rose', group: 'pie', kind: 'pie', description: 'Slice radius shows the value.', options: { rose: true, pieLabels: 'label', innerRadius: 0.15 }, sample: traffic },
  { id: 'radial-bar', name: 'Radial bar', group: 'pie', kind: 'radialBar', description: 'Concentric rings per category.', options: { sweep: 270, progressMax: 100 }, sample: conversion },
  { id: 'polar-bar', name: 'Polar column', group: 'pie', kind: 'polarBar', description: 'Columns wrapped around a circle.', options: { stack: 'stacked' }, sample: wind },
  { id: 'radar', name: 'Radar', group: 'pie', kind: 'radar', description: 'Profiles across several measures.', options: { radarFill: false }, sample: skills },
  { id: 'radar-filled', name: 'Filled radar', group: 'pie', kind: 'radar', description: 'Radar shapes with a fill.', options: { radarFill: true }, sample: skills },
  { id: 'radar-circle', name: 'Circular radar', group: 'pie', kind: 'radar', description: 'A radar web with round rings.', options: { radarShape: 'circle', radarFill: true }, sample: skills },

  // Scatter
  { id: 'scatter', name: 'Scatter', group: 'scatter', kind: 'scatter', description: 'How two measures relate.', sample: adSpend },
  { id: 'scatter-trend', name: 'Scatter + trend', group: 'scatter', kind: 'scatter', description: 'With a best-fit line.', options: { trendline: true }, sample: adSpend },
  { id: 'bubble', name: 'Bubble', group: 'scatter', kind: 'bubble', description: 'X, Y and size in one view.', options: { showValues: true }, sample: countries },

  // Distribution
  { id: 'histogram', name: 'Histogram', group: 'distribution', kind: 'histogram', description: 'How values are spread.', options: { valueAxisTitle: 'Count' }, selection: { labelColumn: -1 }, sample: responseTimes },
  { id: 'boxplot', name: 'Box plot', group: 'distribution', kind: 'boxplot', description: 'Median, quartiles and outliers.', sample: scores },
  { id: 'heatmap', name: 'Heatmap', group: 'distribution', kind: 'heatmap', description: 'Intensity across two dimensions.', options: { showValues: true }, sample: activity },
  { id: 'parallel', name: 'Parallel coordinates', group: 'distribution', kind: 'parallel', description: 'Compare items across many measures.', sample: cars },

  // Flow & hierarchy
  { id: 'treemap', name: 'Treemap', group: 'flow', kind: 'treemap', description: 'Nested rectangles sized by value.', options: { showValues: true }, sample: budget },
  { id: 'sunburst', name: 'Sunburst', group: 'flow', kind: 'sunburst', description: 'A hierarchy as rings.', options: { innerRadius: 0.15 }, sample: budget },
  { id: 'sankey', name: 'Sankey', group: 'flow', kind: 'sankey', description: 'Flows between stages.', sample: energy },
  { id: 'chord', name: 'Chord', group: 'flow', kind: 'chord', description: 'Connections between groups.', sample: migration },
  { id: 'funnel', name: 'Funnel', group: 'flow', kind: 'funnel', description: 'Drop-off between stages.', options: { showValues: true }, sample: funnel },
  { id: 'pyramid', name: 'Pyramid', group: 'flow', kind: 'funnel', description: 'Stages stacked as a pyramid.', options: { funnelShape: 'pyramid', showValues: true }, sample: funnel },

  // Business
  { id: 'waterfall', name: 'Waterfall', group: 'business', kind: 'waterfall', description: 'How a total is built up.', options: { showValues: true }, sample: profitBridge },
  { id: 'candlestick', name: 'Candlestick', group: 'business', kind: 'candlestick', description: 'Open, high, low and close.', sample: stock },
  { id: 'combo-business', name: 'Revenue vs target', group: 'business', kind: 'combo', description: 'Actuals as bars, target as a line.', options: { showValues: true }, sample: target },

  // Progress & KPI
  { id: 'progress-ring', name: 'Progress ring', group: 'progress', kind: 'progressRing', description: 'Completion as a ring.', options: { showValues: true }, sample: goals },
  { id: 'progress-bar', name: 'Progress bar', group: 'progress', kind: 'progressBar', description: 'Completion as bars.', options: { showValues: true, cornerRadius: 999 }, sample: goals },
  { id: 'gauge', name: 'Gauge', group: 'progress', kind: 'gauge', description: 'A needle on a dial.', options: { showValues: true, sweep: 240 }, sample: satisfaction },
  { id: 'gauge-half', name: 'Half gauge', group: 'progress', kind: 'gauge', description: 'A semicircular dial.', options: { showValues: true, sweep: 180 }, sample: satisfaction },
  { id: 'pictogram', name: 'Pictogram', group: 'progress', kind: 'pictogram', description: 'Values as rows of icons.', options: { showValues: true, progressMax: 10, pictogramCount: 10 }, sample: survey },
]

export const DEFAULT_PRESET_ID = 'column-grouped'

export const getPreset = (id: string | undefined): ChartPreset =>
  CHART_PRESETS.find((p) => p.id === id) ?? CHART_PRESETS.find((p) => p.id === DEFAULT_PRESET_ID)!

/** Starter grid for a fresh chart of this kind: the header row plus empty rows. */
export const blankDataFor = (preset: ChartPreset, rows = 5): ChartData => {
  const sample = preset.sample()
  return { headers: [...sample.headers], rows: Array.from({ length: rows }, () => sample.headers.map(() => '')) }
}
