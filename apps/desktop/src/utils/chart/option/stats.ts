import { contrastInk, sequentialScale, withAlpha } from '../palettes'
import { type Ctx, gridFromBox, layoutGradientLegend, layoutLegend, layoutTitle } from './context'
import { categoryAxis, categoryValueAxes, isNum, seriesLegend, tickFormatter, valueAxis, valueLabel } from './cartesian'

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v))

/** Least-squares fit y = a + b·x. */
export const linearFit = (points: [number, number][]) => {
  const n = points.length
  if (n < 2) return null
  const mx = points.reduce((s, p) => s + p[0], 0) / n
  const my = points.reduce((s, p) => s + p[1], 0) / n
  let num = 0
  let den = 0
  for (const [x, y] of points) {
    num += (x - mx) * (y - my)
    den += (x - mx) ** 2
  }
  if (!den) return null
  const b = num / den
  return { a: my - b * mx, b }
}

// ─── Scatter ───

export const scatterOption = (c: Ctx) => {
  const { o, ds } = c
  const cats = ds.categories
  const hasX = ds.series.length > 1
  const xs = hasX ? ds.series[0].values : cats.map((_, i) => i + 1)
  const ys = hasX ? ds.series.slice(1) : ds.series
  layoutTitle(c)
  layoutLegend(c, ys.length >= 2 ? ys.map((s) => ({ name: s.name, color: s.color, shape: 'circle' as const })) : null)

  const xAxis = {
    ...valueAxis(c, { values: xs, horizontal: true, scale: true, name: o.categoryAxisTitle || (hasX ? ds.series[0].name : '') }),
    min: undefined,
    max: undefined,
    axisLine: { show: o.showAxisLine, onZero: false, lineStyle: { color: c.axisColor, width: Math.max(0.5, c.px(1)) } },
  }
  xAxis.axisLabel = { ...xAxis.axisLabel, show: o.showCategoryAxis && !c.minimal }
  const yAxis = valueAxis(c, {
    values: ys.flatMap((s) => s.values),
    scale: true,
    name: o.valueAxisTitle || (ys.length === 1 && hasX ? ys[0].name : ''),
  })

  const series: any[] = []
  ys.forEach((s) => {
    const points = cats
      .map((cat, i) => (isNum(xs[i]) && isNum(s.values[i]) ? [xs[i] as number, s.values[i] as number, cat.label] : null))
      .filter((p): p is [number, number, string] => !!p)
    series.push({
      type: 'scatter',
      name: s.name,
      symbolSize: c.px(o.pointSize) * 1.35,
      itemStyle: { color: s.color, borderColor: c.ring, borderWidth: Math.max(1, c.px(1.5)), opacity: 0.92 },
      data: points,
      label: valueLabel(c, { position: 'top', formatter: (p: any) => p.data[2] }),
      labelLayout: { hideOverlap: true },
      z: 3,
    })
    const fit = o.trendline ? linearFit(points.map((p) => [p[0], p[1]])) : null
    if (fit) {
      const xsOnly = points.map((p) => p[0])
      const x0 = Math.min(...xsOnly)
      const x1 = Math.max(...xsOnly)
      series.push({
        type: 'line',
        name: `${s.name} trend`,
        data: [[x0, fit.a + fit.b * x0], [x1, fit.a + fit.b * x1]],
        showSymbol: false,
        silent: true,
        z: 2,
        lineStyle: { color: s.color, width: Math.max(1, c.px(o.lineWidth) * 0.8), type: [c.px(6), c.px(5)] },
      })
    }
  })
  return { grid: gridFromBox(c), xAxis, yAxis, series }
}

// ─── Bubble ───

export const bubbleOption = (c: Ctx) => {
  const { o, ds } = c
  const [X, Y, S] = ds.series
  if (!X || !Y) return null
  const sizes = S ? S.values : ds.categories.map(() => 1)
  const maxS = Math.max(0, ...sizes.filter(isNum).map(Math.abs))
  const maxD = c.px(o.bubbleMaxSize) * 2
  const diameter = (v: number | null) => (maxS ? Math.max(c.px(6), Math.sqrt(Math.abs(v ?? 0) / maxS) * maxD) : maxD / 2)

  layoutTitle(c)
  layoutLegend(c, ds.categories.map((cat) => ({ name: cat.label, color: cat.color, shape: 'circle' as const })))
  const xAxis = {
    ...valueAxis(c, { values: X.values, horizontal: true, scale: true, name: o.categoryAxisTitle || X.name }),
    min: undefined,
    max: undefined,
    axisLine: { show: o.showAxisLine, onZero: false, lineStyle: { color: c.axisColor, width: Math.max(0.5, c.px(1)) } },
  }
  xAxis.axisLabel = { ...xAxis.axisLabel, show: o.showCategoryAxis && !c.minimal }
  const yAxis = valueAxis(c, { values: Y.values, scale: true, name: o.valueAxisTitle || Y.name })

  const series = ds.categories.map((cat, i) => {
    const d = diameter(sizes[i])
    const inside = c.measure(cat.label, c.fontSize * 0.85) + c.fontSize < d
    return {
      type: 'scatter',
      name: cat.label,
      data: isNum(X.values[i]) && isNum(Y.values[i]) ? [[X.values[i], Y.values[i], sizes[i]]] : [],
      symbolSize: d,
      itemStyle: { color: withAlpha(cat.color, 0.8), borderColor: cat.color, borderWidth: Math.max(1, c.px(1.5)) },
      label: valueLabel(c, {
        position: inside ? 'inside' : 'top',
        formatter: () => cat.label,
        ...(inside ? { color: contrastInk(cat.color), fontSize: c.fontSize * 0.85 } : {}),
      }),
      labelLayout: { hideOverlap: true },
    }
  })
  return { grid: gridFromBox(c), xAxis, yAxis, series }
}

// ─── Heatmap ───

export const heatmapOption = (c: Ctx) => {
  const { o, ds } = c
  const xCats = ds.series.map((s) => s.name)
  const yCats = ds.categories.map((cat) => cat.label)
  const cells: [number, number, number][] = []
  ds.series.forEach((s, si) => s.values.forEach((v, ci) => isNum(v) && cells.push([si, ci, v])))
  if (!cells.length) return null
  const values = cells.map((cell) => cell[2])
  const min = o.valueMin ?? Math.min(...values)
  const max = o.valueMax ?? Math.max(...values)
  const scale = sequentialScale(o.heatColor, c.ring)
  const colorAt = (v: number) => scale(max === min ? 1 : (v - min) / (max - min))

  layoutTitle(c)
  layoutGradientLegend(c, min, max, [0, 0.25, 0.5, 0.75, 1].map((t) => scale(t)))
  // Columns along the top-to-bottom reading order: x = numeric columns, y = rows.
  const xAxis = { ...categoryAxis(c, { categories: xCats, horizontal: false, values: [] }), axisLine: { show: false } }
  const yAxis = {
    ...categoryAxis(c, { categories: yCats, horizontal: true, values: [] }),
    axisLine: { show: false },
    name: c.minimal ? '' : o.valueAxisTitle,
    nameRotate: 90,
  }
  return {
    grid: gridFromBox(c),
    xAxis,
    yAxis,
    // ECharts heatmaps need a visual map; the legend above is drawn by us.
    visualMap: {
      show: false,
      type: 'continuous',
      min,
      max: max === min ? min + 1 : max,
      dimension: 2,
      seriesIndex: 0,
      inRange: { color: [0, 0.25, 0.5, 0.75, 1].map((t) => scale(t)) },
    },
    series: [{
      type: 'heatmap',
      data: cells.map(([x, y, v]) => {
        const color = colorAt(v)
        return { value: [x, y, v], itemStyle: { color }, label: { color: contrastInk(color) } }
      }),
      itemStyle: {
        borderColor: c.ring,
        borderWidth: Math.max(1, c.px(2)),
        borderRadius: Math.min(c.px(o.cornerRadius), c.px(8)),
      },
      label: valueLabel(c, { formatter: (p: any) => c.fmt(p.value[2]) }),
    }],
  }
}

// ─── Histogram ───

const niceStep = (raw: number) => {
  if (!(raw > 0)) return 1
  const mag = 10 ** Math.floor(Math.log10(raw))
  const norm = raw / mag
  const nice = norm <= 1 ? 1 : norm <= 2 ? 2 : norm <= 2.5 ? 2.5 : norm <= 5 ? 5 : 10
  return nice * mag
}

export const histogramBins = (values: number[], requested: number) => {
  const min = Math.min(...values)
  const max = Math.max(...values)
  const target = requested > 0 ? requested : Math.ceil(Math.log2(values.length) + 1)
  const step = niceStep((max - min || Math.abs(max) || 1) / clamp(target, 1, 100))
  const lo = Math.floor(min / step) * step
  let hi = Math.ceil(max / step) * step
  if (hi <= max) hi += step
  const count = Math.max(1, Math.round((hi - lo) / step))
  return { lo, step, count, edges: Array.from({ length: count + 1 }, (_, i) => lo + i * step) }
}

export const histogramOption = (c: Ctx) => {
  const { o, ds } = c
  const all = ds.series.flatMap((s) => s.values.filter(isNum))
  if (!all.length) return null
  const bins = histogramBins(all, o.bins)
  const counts = ds.series.map((s) => {
    const out = Array.from({ length: bins.count }, () => 0)
    s.values.filter(isNum).forEach((v) => {
      out[clamp(Math.floor((v - bins.lo) / bins.step), 0, bins.count - 1)]++
    })
    return out
  })
  layoutTitle(c)
  layoutLegend(c, seriesLegend(c))
  const overlap = ds.series.length > 1
  const xAxis = {
    ...valueAxis(c, { values: bins.edges, horizontal: true, name: o.categoryAxisTitle }),
    min: bins.lo,
    max: bins.lo + bins.step * bins.count,
    interval: bins.step,
    splitLine: { show: false },
    axisLine: { show: o.showAxisLine, lineStyle: { color: c.axisColor, width: Math.max(0.5, c.px(1)) } },
  }
  xAxis.axisLabel = { ...xAxis.axisLabel, show: o.showCategoryAxis && !c.minimal, formatter: tickFormatter(c, bins.edges) }
  const yAxis = { ...valueAxis(c, { values: counts.flat() }), minInterval: 1, min: 0, max: undefined }
  const gap = Math.max(0.5, c.px(1))
  const series = counts.map((cs, si) => ({
    type: 'custom',
    name: ds.series[si].name,
    encode: { x: [0, 1], y: 2 },
    data: cs.map((count, i) => [bins.edges[i], bins.edges[i + 1], count]),
    renderItem: (_: any, api: any) => {
      const x0 = api.value(0)
      const x1 = api.value(1)
      const count = api.value(2)
      const a = api.coord([x0, count])
      const b = api.coord([x1, 0])
      const color = ds.series[si].color
      const children: any[] = []
      if (count > 0) {
        children.push({
          type: 'rect',
          shape: { x: a[0] + gap, y: a[1], width: Math.max(0.5, b[0] - a[0] - gap * 2), height: b[1] - a[1], r: [Math.min(c.px(o.cornerRadius), 4 * c.k), Math.min(c.px(o.cornerRadius), 4 * c.k), 0, 0] },
          style: { fill: overlap ? withAlpha(color, 0.6) : color },
        })
      }
      if (o.showValues && !c.minimal && count > 0) {
        children.push({
          type: 'text',
          x: (a[0] + b[0]) / 2,
          y: a[1] - c.fontSize * 0.3,
          style: { text: `${count}`, fill: c.ink, font: c.font(c.fontSize * 0.88), align: 'center', verticalAlign: 'bottom' },
        })
      }
      return { type: 'group', children }
    },
  }))
  return { grid: gridFromBox(c), xAxis, yAxis, series }
}

// ─── Box plot ───

const quantile = (sorted: number[], p: number) => {
  if (!sorted.length) return NaN
  const pos = (sorted.length - 1) * p
  const lo = Math.floor(pos)
  const hi = Math.ceil(pos)
  return sorted[lo] + (sorted[hi] - sorted[lo]) * (pos - lo)
}

export const boxStats = (values: number[]) => {
  const sorted = [...values].sort((a, b) => a - b)
  const q1 = quantile(sorted, 0.25)
  const median = quantile(sorted, 0.5)
  const q3 = quantile(sorted, 0.75)
  const iqr = q3 - q1
  const loFence = q1 - 1.5 * iqr
  const hiFence = q3 + 1.5 * iqr
  const inside = sorted.filter((v) => v >= loFence && v <= hiFence)
  return {
    min: inside.length ? inside[0] : sorted[0],
    q1,
    median,
    q3,
    max: inside.length ? inside[inside.length - 1] : sorted[sorted.length - 1],
    outliers: sorted.filter((v) => v < loFence || v > hiFence),
  }
}

export const boxplotOption = (c: Ctx) => {
  const { o, ds } = c
  const groups = ds.series.map((s) => ({ s, values: s.values.filter(isNum) })).filter((g) => g.values.length)
  if (!groups.length) return null
  const horizontal = o.orientation === 'horizontal'
  const stats = groups.map((g) => boxStats(g.values))
  layoutTitle(c)
  const axes = categoryValueAxes(c, {
    categories: groups.map((g) => g.s.name),
    horizontal,
    values: groups.flatMap((g) => g.values),
    scale: true,
  })
  const plotLen = horizontal ? c.height - c.box.top - c.box.bottom : c.width - c.box.left - c.box.right
  const boxMax = Math.max(c.px(8), (plotLen / groups.length) * clamp(o.barWidth, 0.1, 1) * 0.85)
  const line = Math.max(1, c.px(o.lineWidth) * 0.8)
  return {
    grid: gridFromBox(c),
    ...axes,
    series: [
      {
        type: 'boxplot',
        boxWidth: [Math.min(c.px(8), boxMax), boxMax],
        data: stats.map((st, i) => ({
          value: [st.min, st.q1, st.median, st.q3, st.max],
          itemStyle: { color: withAlpha(groups[i].s.color, 0.22), borderColor: groups[i].s.color, borderWidth: line },
        })),
      },
      {
        type: 'scatter',
        name: 'Outliers',
        symbolSize: c.px(o.pointSize) * 0.85,
        data: stats.flatMap((st, i) => st.outliers.map((v) => ({
          value: horizontal ? [v, i] : [i, v],
          itemStyle: { color: c.ring, borderColor: groups[i].s.color, borderWidth: line },
        }))),
      },
    ],
  }
}
