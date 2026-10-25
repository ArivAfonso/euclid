import { formatNumber } from '../format'
import { contrastInk, withAlpha } from '../palettes'
import type { SeriesType } from '../types'
import { type Ctx, type LegendEntry, gridFromBox, layoutLegend, layoutTitle } from './context'

export const isNum = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v)
const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v))

/** Data labels: off unless "Show values" is on. */
export const valueLabel = (c: Ctx, extra: Record<string, any> = {}) => ({
  show: c.o.showValues && !c.minimal,
  ...c.text(c.fontSize * 0.92, c.ink),
  ...extra,
})

/** Legend for series: needed only when there is more than one. */
export const seriesLegend = (c: Ctx, shape: LegendEntry['shape'] = 'square'): LegendEntry[] | null =>
  c.ds.series.length >= 2 ? c.ds.series.map((s) => ({ name: s.name, color: s.color, shape })) : null

const niceCeil = (v: number) => {
  if (v <= 0) return 1
  const mag = 10 ** Math.floor(Math.log10(v))
  return Math.ceil(v / mag) * mag
}

export interface AxisSetup {
  categories: string[]
  horizontal: boolean
  boundaryGap?: boolean
  /** Every value plotted on the value axis, to size its labels. */
  values: (number | null | undefined)[]
  percent?: boolean
  /** Show absolute values on the value axis (mirrored bars). */
  absLabels?: boolean
  /** Fit the axis to the data instead of starting at zero. */
  scale?: boolean
}

export const tickFormatter = (c: Ctx, values: (number | null | undefined)[], opts: { percent?: boolean; abs?: boolean } = {}) => {
  const maxAbs = Math.max(0, ...values.filter(isNum).map(Math.abs))
  const compact = c.o.numberFormat.compact || maxAbs >= 10000
  return (v: number) => {
    const value = opts.abs ? Math.abs(v) : v
    if (opts.percent) return `${formatNumber(value, {}, { bare: true })}%`
    return formatNumber(value, { ...c.o.numberFormat, decimals: -1 }, { compact })
  }
}

export const valueAxis = (c: Ctx, setup: { values: (number | null | undefined)[]; horizontal?: boolean; percent?: boolean; abs?: boolean; scale?: boolean; name?: string }) => {
  const { o } = c
  const hasNegative = setup.values.some((v) => isNum(v) && v < 0)
  return {
    type: 'value',
    scale: !!setup.scale,
    min: setup.percent ? (hasNegative ? undefined : 0) : o.valueMin ?? undefined,
    max: setup.percent ? (hasNegative ? undefined : 100) : o.valueMax ?? undefined,
    splitNumber: Math.max(1, o.tickCount),
    axisLine: { show: false },
    axisTick: { show: false },
    axisLabel: {
      show: o.showValueAxis && !c.minimal,
      ...c.text(),
      formatter: tickFormatter(c, setup.values, { percent: setup.percent, abs: setup.abs }),
      margin: c.fontSize * 0.6,
      hideOverlap: true,
    },
    splitLine: { show: o.showGrid, lineStyle: { color: o.gridColor, width: Math.max(0.5, c.px(1)) } },
    name: c.minimal ? '' : setup.name ?? o.valueAxisTitle,
    nameLocation: 'middle',
    nameGap: c.fontSize,
    nameMoveOverlap: true,
    nameRotate: setup.horizontal ? 0 : 90,
    nameTextStyle: c.text(c.fontSize, c.axisTitleInk, 600),
  }
}

export const categoryAxis = (c: Ctx, setup: AxisSetup) => {
  const { o } = c
  const n = Math.max(1, setup.categories.length)
  const labelW = Math.max(0, ...setup.categories.map((t) => c.measure(t)))
  let rotate = 0
  let interval: number | 'auto' = 0
  if (!setup.horizontal) {
    const tickW = o.showValueAxis ? c.measure(tickFormatter(c, setup.values)(niceCeil(Math.max(0, ...setup.values.filter(isNum).map(Math.abs))))) + c.fontSize : 0
    const axisLen = c.width - c.box.left - c.box.right - tickW - (o.valueAxisTitle ? c.fontSize * 1.8 : 0)
    const band = axisLen / n
    if (o.labelRotation >= 0) rotate = o.labelRotation
    else if (labelW > band * 0.92) rotate = band < c.fontSize * 1.8 ? 90 : 45
    if (band < c.fontSize * 1.15) interval = 'auto'
  } else if ((c.height - c.box.top - c.box.bottom) / n < c.fontSize * 1.15) {
    interval = 'auto'
  }
  const maxWidth = setup.horizontal ? c.width * 0.3 : rotate ? c.height * 0.3 : undefined
  return {
    type: 'category',
    data: setup.categories,
    boundaryGap: setup.boundaryGap ?? true,
    inverse: setup.horizontal,
    axisLine: { show: o.showAxisLine, lineStyle: { color: c.axisColor, width: Math.max(0.5, c.px(1)) } },
    axisTick: { show: false },
    axisLabel: {
      show: o.showCategoryAxis && !c.minimal,
      ...c.text(),
      rotate,
      interval,
      margin: c.fontSize * 0.6,
      ...(maxWidth ? { width: maxWidth, overflow: 'truncate' } : {}),
      hideOverlap: interval === 'auto',
    },
    splitLine: { show: o.showCategoryGrid, lineStyle: { color: o.gridColor, width: Math.max(0.5, c.px(1)) } },
    name: c.minimal ? '' : o.categoryAxisTitle,
    nameLocation: 'middle',
    nameGap: c.fontSize,
    nameMoveOverlap: true,
    nameTextStyle: c.text(c.fontSize, c.axisTitleInk, 600),
  }
}

export const categoryValueAxes = (c: Ctx, setup: AxisSetup) => {
  const cat = categoryAxis(c, setup)
  const val = valueAxis(c, { values: setup.values, horizontal: setup.horizontal, percent: setup.percent, abs: setup.absLabels, scale: setup.scale })
  return setup.horizontal ? { xAxis: val, yAxis: cat } : { xAxis: cat, yAxis: val }
}

/** Each category's values as a share (%) of its total. */
const toPercent = (values: (number | null)[][]) => {
  const n = Math.max(0, ...values.map((v) => v.length))
  const totals = Array.from({ length: n }, (_, i) => values.reduce((sum, vs) => sum + Math.abs(vs[i] ?? 0), 0))
  return values.map((vs) => vs.map((v, i) => (v === null ? null : totals[i] ? (v / totals[i]) * 100 : 0)))
}

const roundPct = (v: number) => (Math.abs(v) < 10 ? Math.round(v * 10) / 10 : Math.round(v))

/** Rounded corners at the data end only (square at the baseline). */
const dataEndRadius = (r: number, value: number, horizontal: boolean) => {
  if (!r || !value) return 0
  if (!horizontal) return value > 0 ? [r, r, 0, 0] : [0, 0, r, r]
  return value > 0 ? [0, r, r, 0] : [r, 0, 0, r]
}

// ─── Bar ───

export const barOption = (c: Ctx) => {
  const { o, ds } = c
  const horizontal = o.orientation === 'horizontal'
  const stacked = o.stack !== 'none'
  const percent = o.stack === 'percent'
  const cats = ds.categories.map((x) => x.label)
  let values = ds.series.map((s) => [...s.values])
  if (o.mirror && values.length > 1) values[0] = values[0].map((v) => (v === null ? null : -Math.abs(v)))
  if (percent) values = toPercent(values)
  const fmtValue = (v: number) => (percent ? `${roundPct(Math.abs(v))}%` : c.fmt(o.mirror ? Math.abs(v) : v))

  layoutTitle(c)
  if (o.signColors && ds.series.length === 1) {
    layoutLegend(c, [
      { name: 'Positive', color: o.positiveColor },
      { name: 'Negative', color: o.negativeColor },
    ])
  } else {
    layoutLegend(c, seriesLegend(c))
  }
  const axes = categoryValueAxes(c, { categories: cats, horizontal, values: values.flat(), percent, absLabels: o.mirror })

  if (o.barStyle !== 'bar') {
    return { grid: gridFromBox(c), ...axes, series: stickSeries(c, values, horizontal, fmtValue) }
  }

  const r = c.px(o.cornerRadius)
  const n = values.length
  const outerIndex = (ci: number, sign: number) => {
    for (let si = n - 1; si >= 0; si--) {
      const v = values[si][ci]
      if (v !== null && v !== 0 && Math.sign(v) === sign) return si
    }
    return -1
  }
  const barGap = clamp(1 - o.barWidth, 0, 0.95)
  const series = values.map((vs, si) => {
    const s = ds.series[si]
    return {
      type: 'bar',
      name: s.name,
      stack: stacked ? 'total' : undefined,
      barCategoryGap: `${Math.round(barGap * 100)}%`,
      barGap: '12%',
      itemStyle: { color: s.color },
      labelLayout: { hideOverlap: true },
      label: valueLabel(c, { formatter: (p: any) => fmtValue(p.value) }),
      data: vs.map((v, ci) => {
        if (v === null) return null
        const color = o.signColors ? (v >= 0 ? o.positiveColor : o.negativeColor) : s.color
        const outer = !stacked || outerIndex(ci, Math.sign(v)) === si
        return {
          value: v,
          itemStyle: {
            color,
            borderRadius: outer ? dataEndRadius(r, v, horizontal) : 0,
          },
          label: stacked
            ? { position: 'inside', color: contrastInk(color) }
            : { position: horizontal ? (v < 0 ? 'left' : 'right') : v < 0 ? 'bottom' : 'top' },
        }
      }),
    }
  })
  return { grid: gridFromBox(c), ...axes, series }
}

/** Lollipops and dot plots, drawn as custom marks so groups line up. */
const stickSeries = (c: Ctx, values: (number | null)[][], horizontal: boolean, fmtValue: (v: number) => string) => {
  const { o, ds } = c
  const n = values.length
  const dot = o.barStyle === 'dot'
  const radius = Math.max(2, c.px(o.pointSize) * (dot ? 0.7 : 0.75))
  const pt = (cat: number, val: number) => (horizontal ? [val, cat] : [cat, val])
  const encode = horizontal ? { x: 1, y: 0 } : { x: 0, y: 1 }
  const bandOf = (api: any) => {
    const size = api.size(horizontal ? [0, 1] : [1, 0])
    return horizontal ? size[1] : size[0]
  }
  const out: any[] = []

  if (dot && n > 1) {
    // A thin rule joins each category's dots.
    const ranges = values[0].map((_, ci) => {
      const vs = values.map((s) => s[ci]).filter(isNum)
      return vs.length ? [ci, Math.min(...vs), Math.max(...vs)] : [ci, null, null]
    })
    out.push({
      type: 'custom',
      name: '__range',
      silent: true,
      z: 1,
      encode: horizontal ? { x: [1, 2], y: 0 } : { x: 0, y: [1, 2] },
      data: ranges,
      renderItem: (_: any, api: any) => {
        const ci = api.value(0)
        const lo = api.value(1)
        const hi = api.value(2)
        if (!isNum(lo) || !isNum(hi)) return null
        const a = api.coord(pt(ci, lo))
        const b = api.coord(pt(ci, hi))
        return {
          type: 'line',
          shape: { x1: a[0], y1: a[1], x2: b[0], y2: b[1] },
          style: { stroke: o.gridColor, lineWidth: Math.max(1, radius * 0.6), lineCap: 'round' },
        }
      },
    })
  }

  values.forEach((vs, si) => {
    const s = ds.series[si]
    out.push({
      type: 'custom',
      name: s.name,
      z: 2,
      encode,
      data: vs.map((v, ci) => [ci, v]),
      dimensions: ['category', 'value'],
      renderItem: (_: any, api: any) => {
        const ci = api.value(0)
        const v = api.value(1)
        if (!isNum(v)) return null
        const band = bandOf(api)
        const offset = !dot && n > 1 ? (si - (n - 1) / 2) * ((band * o.barWidth) / n) : 0
        const base = api.coord(pt(ci, 0))
        const tip = api.coord(pt(ci, v))
        if (horizontal) {
          base[1] += offset
          tip[1] += offset
        } else {
          base[0] += offset
          tip[0] += offset
        }
        const color = o.signColors ? (v >= 0 ? o.positiveColor : o.negativeColor) : s.color
        const children: any[] = []
        if (!dot) {
          children.push({
            type: 'line',
            shape: { x1: base[0], y1: base[1], x2: tip[0], y2: tip[1] },
            style: { stroke: color, lineWidth: Math.max(1, c.px(o.lineWidth)), lineCap: 'round' },
          })
        }
        children.push({
          type: 'circle',
          shape: { cx: tip[0], cy: tip[1], r: radius },
          style: { fill: color, stroke: c.ring, lineWidth: Math.max(1, c.px(2)) },
        })
        if (o.showValues && !c.minimal) {
          const gap = radius + c.fontSize * 0.4
          const sign = v < 0 ? -1 : 1
          children.push({
            type: 'text',
            x: horizontal ? tip[0] + sign * gap : tip[0],
            y: horizontal ? tip[1] : tip[1] - sign * gap,
            style: {
              text: fmtValue(v),
              fill: c.ink,
              font: c.font(c.fontSize * 0.92),
              align: horizontal ? (sign > 0 ? 'left' : 'right') : 'center',
              verticalAlign: horizontal ? 'middle' : sign > 0 ? 'bottom' : 'top',
            },
          })
        }
        return { type: 'group', children }
      },
    })
  })
  return out
}

// ─── Line & area ───

const lineSeries = (c: Ctx, si: number, data: (number | null)[], stacked: boolean) => {
  const { o, ds } = c
  const s = ds.series[si]
  const opacity = clamp(o.areaOpacity, 0, 1)
  const areaColor = stacked
    ? withAlpha(s.color, opacity)
    : {
        type: 'linear', x: 0, y: 0, x2: 0, y2: 1,
        colorStops: [
          { offset: 0, color: withAlpha(s.color, Math.min(1, opacity * 1.6)) },
          { offset: 1, color: withAlpha(s.color, opacity * 0.15) },
        ],
      }
  return {
    type: 'line',
    name: s.name,
    data,
    stack: stacked ? 'total' : undefined,
    smooth: o.curve === 'smooth' ? 0.35 : false,
    smoothMonotone: o.curve === 'smooth' ? 'x' : undefined,
    step: o.curve === 'step' ? 'middle' : false,
    showSymbol: o.showPoints,
    symbol: 'circle',
    symbolSize: c.px(o.pointSize),
    lineStyle: {
      width: c.px(o.lineWidth),
      color: s.color,
      type: o.dashed ? [c.px(6), c.px(5)] : 'solid',
      cap: 'round',
      join: 'round',
    },
    itemStyle: { color: s.color, borderColor: c.ring, borderWidth: Math.max(1, c.px(2)) },
    areaStyle: o.area ? { color: areaColor } : undefined,
    connectNulls: false,
    labelLayout: { hideOverlap: true },
    z: 3,
  }
}

export const lineOption = (c: Ctx) => {
  const { o, ds } = c
  const stacked = o.stack !== 'none'
  const percent = o.stack === 'percent'
  const cats = ds.categories.map((x) => x.label)
  const values = percent ? toPercent(ds.series.map((s) => [...s.values])) : ds.series.map((s) => [...s.values])
  layoutTitle(c)
  layoutLegend(c, seriesLegend(c, o.area ? 'square' : 'line'))
  const axes = categoryValueAxes(c, { categories: cats, horizontal: false, boundaryGap: false, values: values.flat(), percent })
  const series = values.map((vs, si) => ({
    ...lineSeries(c, si, vs, stacked),
    label: valueLabel(c, { position: 'top', formatter: (p: any) => (percent ? `${roundPct(p.value)}%` : c.fmt(p.value)) }),
  }))
  return { grid: gridFromBox(c), ...axes, series }
}

// ─── Combo ───

export const seriesTypeFor = (c: Ctx, name: string, index: number): SeriesType =>
  c.o.seriesTypes?.[name] ?? (index === 0 ? 'bar' : 'line')

export const comboOption = (c: Ctx) => {
  const { o, ds } = c
  const cats = ds.categories.map((x) => x.label)
  layoutTitle(c)
  layoutLegend(c, ds.series.length >= 2
    ? ds.series.map((s, i) => ({ name: s.name, color: s.color, shape: seriesTypeFor(c, s.name, i) === 'bar' ? 'square' as const : 'line' as const }))
    : null)
  const axes = categoryValueAxes(c, { categories: cats, horizontal: false, values: ds.series.flatMap((s) => s.values) })
  const r = c.px(o.cornerRadius)
  const series = ds.series.map((s, si) => {
    if (seriesTypeFor(c, s.name, si) === 'line') {
      return {
        ...lineSeries(c, si, s.values, false),
        label: valueLabel(c, { position: 'top', formatter: (p: any) => c.fmt(p.value) }),
      }
    }
    return {
      type: 'bar',
      name: s.name,
      barCategoryGap: `${Math.round(clamp(1 - o.barWidth, 0, 0.95) * 100)}%`,
      barGap: '12%',
      itemStyle: { color: s.color },
      label: valueLabel(c, { formatter: (p: any) => c.fmt(p.value) }),
      labelLayout: { hideOverlap: true },
      z: 2,
      data: s.values.map((v) =>
        v === null
          ? null
          : { value: v, itemStyle: { borderRadius: dataEndRadius(r, v, false) }, label: { position: v < 0 ? 'bottom' : 'top' } },
      ),
    }
  })
  return { grid: gridFromBox(c), ...axes, series }
}
