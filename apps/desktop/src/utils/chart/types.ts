/**
 * Chart model shared by the canvas object, the renderer and the editor UI.
 *
 * A chart keeps the cells exactly as the user typed them (`ChartData`), which
 * columns/rows feed the plot (`ChartDataSelection`) and how it looks
 * (`ChartOptions`). Everything is plain JSON so it serializes with the canvas.
 */

export type ChartKind =
  | 'bar'
  | 'line'
  | 'combo'
  | 'pie'
  | 'radialBar'
  | 'scatter'
  | 'bubble'
  | 'radar'
  | 'funnel'
  | 'treemap'
  | 'heatmap'
  | 'waterfall'
  | 'histogram'
  | 'boxplot'
  | 'candlestick'
  | 'dumbbell'
  | 'bullet'
  | 'gauge'
  | 'progressRing'
  | 'progressBar'
  | 'pictogram'
  | 'polarBar'
  | 'sankey'
  | 'chord'
  | 'sunburst'
  | 'parallel'

export type StackMode = 'none' | 'stacked' | 'percent'
export type Orientation = 'vertical' | 'horizontal'
export type BarStyle = 'bar' | 'lollipop' | 'dot'
export type CurveType = 'linear' | 'smooth' | 'step'
/** Shape of the little color dot in the legend; 'auto' follows the chart type. */
export type LegendMarker = 'auto' | 'circle' | 'rounded' | 'square' | 'line'

export type LegendPosition = 'top' | 'bottom' | 'left' | 'right'
export type PieLabelMode = 'none' | 'value' | 'percent' | 'label' | 'labelValue' | 'labelPercent'
export type SortMode = 'none' | 'asc' | 'desc'
export type TextAlign = 'left' | 'center' | 'right'
export type FunnelShape = 'funnel' | 'pyramid'
export type RadarShape = 'polygon' | 'circle'
export type PictogramIcon = 'person' | 'circle' | 'square' | 'star' | 'heart' | 'drop' | 'house' | 'check'
export type SeriesType = 'bar' | 'line'

/** The grid as typed: `headers[c]` names column c, `rows[r][c]` is a cell. */
export interface ChartData {
  headers: string[]
  rows: string[][]
}

export interface ChartDataSelection {
  /** Column holding category labels; -1 numbers the rows instead. */
  labelColumn: number
  /** Columns left out of the plot. */
  excludedColumns: number[]
  /** Rows left out of the plot. */
  excludedRows: number[]
  /** Read each row as a series (header cells become the categories). */
  seriesInRows: boolean
}

export interface NumberFormat {
  prefix: string
  suffix: string
  /** Fixed decimal places, or -1 for automatic. */
  decimals: number
  thousands: boolean
  /** 1.2K / 3.4M / 5.6B */
  compact: boolean
}

export interface ChartOptions {
  // Theme
  palette: string
  /** Color overrides keyed by series name (or category name for pie-like charts). */
  colors: Record<string, string>
  /** Empty string = transparent. */
  background: string
  backgroundRadius: number
  padding: number
  fontFamily: string
  fontSize: number
  textColor: string

  // Title
  title: string
  subtitle: string
  titleSize: number
  titleAlign: TextAlign
  /** Empty string = same as the chart's text color. */
  titleColor: string
  titleBold: boolean
  titleItalic: boolean
  titleUnderline: boolean

  // Legend
  showLegend: boolean
  legendPosition: LegendPosition
  legendMarker: LegendMarker
  /** Dot size in px; 0 = automatic (relative to the text). */
  legendMarkerSize: number
  /** Legend text size in px; 0 = same as the body text. */
  legendFontSize: number
  /** Empty string = same as the text color. */
  legendColor: string
  legendBold: boolean
  legendItalic: boolean
  legendUnderline: boolean

  // Axes
  showCategoryAxis: boolean
  showValueAxis: boolean
  showGrid: boolean
  /** Gridlines on the category axis too (vertical lines on an upright chart). */
  showCategoryGrid: boolean
  showAxisLine: boolean
  gridColor: string
  categoryAxisTitle: string
  valueAxisTitle: string
  /** Empty string = same as the text color. */
  axisTitleColor: string
  valueMin: number | null
  valueMax: number | null
  tickCount: number
  /** -1 = automatic, otherwise degrees (0, 45, 90). */
  labelRotation: number

  // Data labels
  showValues: boolean
  numberFormat: NumberFormat
  sort: SortMode

  // Bars
  orientation: Orientation
  stack: StackMode
  barStyle: BarStyle
  /** Share of each category slot filled by bars (0.1 – 1). */
  barWidth: number
  cornerRadius: number
  /** Color bars by sign (positive / negative colors) instead of by series. */
  signColors: boolean
  /** Draw the first series on the other side of the axis (population pyramid). */
  mirror: boolean

  // Lines
  curve: CurveType
  lineWidth: number
  showPoints: boolean
  pointSize: number
  dashed: boolean
  area: boolean
  areaOpacity: number

  // Combo: series name → how it is drawn (default: first series bars, rest lines)
  seriesTypes: Record<string, SeriesType>

  // Pie & radial
  /** Hole size as a share of the radius (0 = pie). */
  innerRadius: number
  /** Degrees clockwise from 12 o'clock. */
  startAngle: number
  /** Degrees of the circle the chart covers. */
  sweep: number
  rose: boolean
  /** Gap between slices in px. */
  sliceGap: number
  pieLabels: PieLabelMode
  pieLabelPosition: 'inside' | 'outside'
  showCenterTotal: boolean

  // Scatter & bubble
  trendline: boolean
  bubbleMaxSize: number

  // Radar
  radarFill: boolean
  radarShape: RadarShape

  // Heatmap
  heatColor: string

  // Waterfall / candlestick
  positiveColor: string
  negativeColor: string
  totalColor: string
  showTotal: boolean

  // Histogram
  /** 0 = automatic (Sturges). */
  bins: number

  // Progress, gauge, bullet & pictogram
  /** Value that means "complete"; 0 = largest value in the data. */
  progressMax: number
  trackColor: string
  /** Ring / bar thickness as a share of the available radius or row. */
  thickness: number
  pictogramIcon: PictogramIcon
  pictogramCount: number

  // Funnel
  funnelShape: FunnelShape
}

export interface ChartSpec {
  version: 1
  kind: ChartKind
  /** Catalogue entry the chart was made from (highlights the type in the UI). */
  preset: string
  data: ChartData
  selection: ChartDataSelection
  options: ChartOptions
}

export type ColumnType = 'text' | 'number' | 'empty'

export interface ChartSeries {
  /** Stable identity: the series name. */
  key: string
  name: string
  /** Column (or row, when series are in rows) the series came from. */
  source: number
  color: string
  values: (number | null)[]
}

export interface ChartCategory {
  label: string
  /** Row (or column, when series are in rows) the category came from. */
  source: number
  color: string
}

/** What the renderer plots: categories along one axis, series across them. */
export interface ChartDataset {
  categories: ChartCategory[]
  series: ChartSeries[]
}
