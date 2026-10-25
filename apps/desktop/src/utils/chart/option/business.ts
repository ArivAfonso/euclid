import chroma from 'chroma-js'
import { formatPercent } from '../format'
import type { PictogramIcon } from '../types'
import { type Ctx, gridFromBox, layoutLegend, layoutTitle } from './context'
import { categoryAxis, categoryValueAxes, isNum, valueLabel } from './cartesian'

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v))
const darken = (color: string, amount: number) => {
  try {
    return chroma(color).darken(amount).hex()
  } catch {
    return color
  }
}

const maxOf = (values: (number | null)[]) => Math.max(0, ...values.filter(isNum))

// ─── Waterfall ───

const TOTAL_LABEL = /^(sub[\s-]?)?totals?\b|^net\b|^ending\b|^closing\b|^balance\b/i

export interface WaterfallStep {
  label: string
  start: number
  end: number
  kind: 'up' | 'down' | 'total'
}

/** Running totals; rows named "Total" / "Subtotal" show the total so far. */
export const waterfallSteps = (labels: string[], values: (number | null)[], appendTotal: boolean): WaterfallStep[] => {
  const steps: WaterfallStep[] = []
  let running = 0
  labels.forEach((label, i) => {
    const v = values[i]
    if (TOTAL_LABEL.test(label.trim())) {
      const end = isNum(v) ? v : running
      running = end
      steps.push({ label, start: 0, end, kind: 'total' })
    } else if (isNum(v)) {
      steps.push({ label, start: running, end: running + v, kind: v >= 0 ? 'up' : 'down' })
      running += v
    }
  })
  if (appendTotal && steps.length && steps[steps.length - 1].kind !== 'total') {
    steps.push({ label: 'Total', start: 0, end: running, kind: 'total' })
  }
  return steps
}

export const waterfallOption = (c: Ctx) => {
  const { o, ds } = c
  const s = ds.series[0]
  if (!s) return null
  const steps = waterfallSteps(ds.categories.map((cat) => cat.label), s.values, o.showTotal)
  if (!steps.length) return null
  const colors = { up: o.positiveColor, down: o.negativeColor, total: o.totalColor }
  layoutTitle(c)
  layoutLegend(c, [
    { name: 'Increase', color: o.positiveColor },
    { name: 'Decrease', color: o.negativeColor },
    { name: 'Total', color: o.totalColor },
  ])
  const axes = categoryValueAxes(c, {
    categories: steps.map((st) => st.label),
    horizontal: false,
    values: steps.flatMap((st) => [st.start, st.end]),
  })
  const kinds: WaterfallStep['kind'][] = ['up', 'down', 'total']
  const r = c.px(o.cornerRadius)
  return {
    grid: gridFromBox(c),
    ...axes,
    series: [{
      type: 'custom',
      name: s.name,
      encode: { x: 0, y: [1, 2] },
      data: steps.map((st, i) => [i, st.start, st.end, kinds.indexOf(st.kind)]),
      renderItem: (_: any, api: any) => {
        const i = api.value(0)
        const start = api.value(1)
        const end = api.value(2)
        const kind = kinds[api.value(3)]
        const band = api.size([1, 0])[0]
        const w = band * clamp(o.barWidth, 0.1, 1)
        const p0 = api.coord([i, start])
        const p1 = api.coord([i, end])
        const x = p0[0] - w / 2
        const y = Math.min(p0[1], p1[1])
        const h = Math.max(1, Math.abs(p1[1] - p0[1]))
        const up = end >= start
        const rr = Math.min(r, w / 2, h)
        const children: any[] = [{
          type: 'rect',
          shape: { x, y, width: w, height: h, r: up ? [rr, rr, 0, 0] : [0, 0, rr, rr] },
          style: { fill: colors[kind] },
        }]
        if (i < steps.length - 1) {
          const next = api.coord([i + 1, end])
          children.push({
            type: 'line',
            shape: { x1: x + w, y1: p1[1], x2: next[0] - w / 2, y2: p1[1] },
            style: { stroke: c.axisColor, lineWidth: Math.max(0.5, c.px(1)), lineDash: [c.px(3), c.px(3)] },
          })
        }
        if (o.showValues && !c.minimal) {
          const delta = end - start
          const text = kind === 'total' ? c.fmt(end) : `${delta > 0 ? '+' : ''}${c.fmt(delta)}`
          children.push({
            type: 'text',
            x: p0[0],
            y: up ? y - c.fontSize * 0.3 : y + h + c.fontSize * 0.3,
            style: { text, fill: c.ink, font: c.font(c.fontSize * 0.9), align: 'center', verticalAlign: up ? 'bottom' : 'top' },
          })
        }
        return { type: 'group', children }
      },
    }],
  }
}

// ─── Candlestick ───

export const candlestickOption = (c: Ctx) => {
  const { o, ds } = c
  const [open, high, low, close] = ds.series
  if (!close) return null
  layoutTitle(c)
  const axes = categoryValueAxes(c, {
    categories: ds.categories.map((cat) => cat.label),
    horizontal: false,
    values: [...open.values, ...high.values, ...low.values, ...close.values],
    scale: true,
  })
  return {
    grid: gridFromBox(c),
    ...axes,
    series: [{
      type: 'candlestick',
      barWidth: `${Math.round(clamp(o.barWidth, 0.1, 1) * 70)}%`,
      data: ds.categories.map((_, i) => {
        const row = [open.values[i], close.values[i], low.values[i], high.values[i]]
        return row.every(isNum) ? row : '-'
      }),
      itemStyle: {
        color: o.positiveColor,
        color0: o.negativeColor,
        borderColor: o.positiveColor,
        borderColor0: o.negativeColor,
        borderWidth: Math.max(1, c.px(1.5)),
      },
    }],
  }
}

// ─── Dumbbell ───

export const dumbbellOption = (c: Ctx) => {
  const { o, ds } = c
  const [a, b] = ds.series
  if (!a || !b) return null
  const horizontal = o.orientation === 'horizontal'
  layoutTitle(c)
  layoutLegend(c, [a, b].map((s) => ({ name: s.name, color: s.color, shape: 'circle' as const })))
  const axes = categoryValueAxes(c, {
    categories: ds.categories.map((cat) => cat.label),
    horizontal,
    values: [...a.values, ...b.values],
    scale: true,
  })
  const pt = (ci: number, v: number) => (horizontal ? [v, ci] : [ci, v])
  const r = Math.max(3, c.px(o.pointSize) * 0.8)
  const dots = (s: typeof a, other: typeof a) => ({
    type: 'scatter',
    name: s.name,
    symbolSize: r * 2,
    z: 3,
    itemStyle: { color: s.color, borderColor: c.ring, borderWidth: Math.max(1, c.px(2)) },
    labelLayout: { hideOverlap: true },
    data: s.values.map((v, ci) => {
      if (!isNum(v)) return null
      const ahead = isNum(other.values[ci]) ? v >= (other.values[ci] as number) : true
      return {
        value: pt(ci, v),
        label: valueLabel(c, {
          formatter: () => c.fmt(v),
          position: horizontal ? (ahead ? 'right' : 'left') : ahead ? 'top' : 'bottom',
        }),
      }
    }),
  })
  return {
    grid: gridFromBox(c),
    ...axes,
    series: [
      {
        type: 'custom',
        silent: true,
        z: 1,
        encode: horizontal ? { x: [1, 2], y: 0 } : { x: 0, y: [1, 2] },
        data: ds.categories.map((_, ci) => [ci, a.values[ci], b.values[ci]]),
        renderItem: (_: any, api: any) => {
          const ci = api.value(0)
          const v1 = api.value(1)
          const v2 = api.value(2)
          if (!isNum(v1) || !isNum(v2)) return null
          const p = api.coord(pt(ci, v1))
          const q = api.coord(pt(ci, v2))
          return {
            type: 'line',
            shape: { x1: p[0], y1: p[1], x2: q[0], y2: q[1] },
            style: { stroke: o.gridColor, lineWidth: Math.max(2, c.px(o.lineWidth) * 1.6), lineCap: 'round' },
          }
        },
      },
      dots(a, b),
      dots(b, a),
    ],
  }
}

// ─── Bullet ───

export const bulletOption = (c: Ctx) => {
  const { o, ds } = c
  const [value, target, maxS] = ds.series
  if (!value) return null
  const rows = ds.categories.map((cat, i) => {
    const v = value.values[i]
    const t = target?.values[i] ?? null
    const m = maxS?.values[i] ?? null
    return { cat, v, t, max: isNum(m) ? m : Math.max(isNum(v) ? v : 0, isNum(t) ? t : 0) * 1.15 || 1 }
  })
  layoutTitle(c)
  const axes = categoryValueAxes(c, {
    categories: rows.map((r) => r.cat.label),
    horizontal: true,
    values: rows.flatMap((r) => [r.v, r.t, r.max, 0]),
  })
  const track = o.trackColor
  const shades = [darken(track, 0.5), darken(track, 0.25), track]
  const ink = c.o.textColor
  return {
    grid: gridFromBox(c),
    ...axes,
    series: [{
      type: 'custom',
      name: value.name,
      encode: { x: [1, 2, 3], y: 0 },
      data: rows.map((r, i) => [i, r.v, r.t, r.max]),
      renderItem: (_: any, api: any) => {
        const i = api.value(0)
        const v = api.value(1)
        const t = api.value(2)
        const max = api.value(3)
        const band = api.size([0, 1])[1]
        const bandH = band * clamp(0.3 + o.thickness, 0.2, 0.9)
        const barH = bandH * 0.38
        const [x0, cy] = api.coord([0, i])
        const xAt = (val: number) => api.coord([val, i])[0]
        const children: any[] = []
        const ranges: [number, number][] = [[0, 0.6], [0.6, 0.8], [0.8, 1]]
        ranges.forEach(([from, to], k) => {
          const xa = xAt(max * from)
          const xb = xAt(max * to)
          children.push({ type: 'rect', shape: { x: xa, y: cy - bandH / 2, width: Math.max(0, xb - xa), height: bandH }, style: { fill: shades[k] } })
        })
        if (isNum(v)) {
          const xv = xAt(v)
          const rr = Math.min(c.px(o.cornerRadius), barH / 2)
          children.push({
            type: 'rect',
            shape: { x: Math.min(x0, xv), y: cy - barH / 2, width: Math.abs(xv - x0), height: barH, r: v >= 0 ? [0, rr, rr, 0] : [rr, 0, 0, rr] },
            style: { fill: value.color },
          })
        }
        if (isNum(t)) {
          const xt = xAt(t)
          children.push({
            type: 'line',
            shape: { x1: xt, y1: cy - bandH * 0.42, x2: xt, y2: cy + bandH * 0.42 },
            style: { stroke: ink, lineWidth: Math.max(2, c.px(3)) },
          })
        }
        if (o.showValues && !c.minimal && isNum(v)) {
          children.push({
            type: 'text',
            x: xAt(max) + c.fontSize * 0.5,
            y: cy,
            style: {
              text: isNum(t) ? `${c.fmt(v)} / ${c.fmt(t)}` : c.fmt(v),
              fill: c.ink,
              font: c.font(c.fontSize * 0.9),
              align: 'left',
              verticalAlign: 'middle',
            },
          })
        }
        return { type: 'group', children }
      },
    }],
  }
}

// ─── Progress bar ───

/** Max for progress-style charts: the configured max, else the largest value. */
export const progressMaxOf = (c: Ctx, values: (number | null)[]) =>
  c.o.progressMax > 0 ? c.o.progressMax : maxOf(values) || 1

const rightLabels = (c: Ctx, labels: string[]) => ({
  type: 'category',
  data: labels,
  inverse: true,
  position: 'right',
  axisLine: { show: false },
  axisTick: { show: false },
  axisLabel: { show: c.o.showValues && !c.minimal, ...c.text(c.fontSize, c.ink, 600), margin: c.fontSize * 0.6 },
})

export const progressBarOption = (c: Ctx) => {
  const { o, ds } = c
  const s = ds.series[0]
  if (!s) return null
  const max = progressMaxOf(c, s.values)
  const values = s.values.map((v) => (isNum(v) ? clamp(v, 0, max) : null))
  layoutTitle(c)
  const cats = categoryAxis(c, { categories: ds.categories.map((cat) => cat.label), horizontal: true, values: [] })
  const r = c.px(o.cornerRadius)
  return {
    grid: gridFromBox(c),
    xAxis: { type: 'value', min: 0, max, show: false },
    yAxis: [
      { ...cats, axisLine: { show: false } },
      rightLabels(c, s.values.map((v) => (isNum(v) ? formatPercent(v / max) : ''))),
    ],
    series: [{
      type: 'bar',
      name: s.name,
      barWidth: `${Math.round(clamp(o.thickness * 250, 10, 100))}%`,
      showBackground: true,
      backgroundStyle: { color: o.trackColor, borderRadius: r },
      data: values.map((v, i) => (v === null ? null : { value: v, itemStyle: { color: ds.categories[i].color, borderRadius: r } })),
    }],
  }
}

// ─── Pictogram ───

/** Icon outlines drawn on a 24 × 24 grid. */
export const PICTOGRAM_PATHS: Record<PictogramIcon, string> = {
  person: 'path://M12 2a4.5 4.5 0 1 1 0 9a4.5 4.5 0 1 1 0-9zM3 22v-2.5C3 15.9 7 13 12 13s9 2.9 9 6.5V22z',
  circle: 'circle',
  square: 'roundRect',
  star: 'path://M12 1.5l3.2 6.6 7.3 1-5.3 5.1 1.3 7.2L12 18l-6.5 3.4 1.3-7.2L1.5 9.1l7.3-1z',
  heart: 'path://M12 21.6l-1.5-1.3C5.3 15.6 2 12.6 2 8.8 2 5.7 4.4 3.3 7.5 3.3c1.7 0 3.4.8 4.5 2.1 1.1-1.3 2.8-2.1 4.5-2.1 3.1 0 5.5 2.4 5.5 5.5 0 3.8-3.3 6.8-8.5 11.5z',
  drop: 'path://M12 1.5S4.5 10 4.5 15a7.5 7.5 0 0 0 15 0C19.5 10 12 1.5 12 1.5z',
  house: 'path://M12 2.5L1.5 12H5v9.5h5.5V15h3v6.5H19V12h3.5z',
  check: 'path://M2 13.2l3.2-3.2 5 5L18.8 6.4 22 9.6 10.2 21.4z',
}

export const pictogramOption = (c: Ctx) => {
  const { o, ds } = c
  const s = ds.series[0]
  if (!s) return null
  const max = progressMaxOf(c, s.values)
  const count = clamp(Math.round(o.pictogramCount) || 10, 1, 50)
  layoutTitle(c)
  const cats = categoryAxis(c, { categories: ds.categories.map((cat) => cat.label), horizontal: true, values: [] })
  const symbol = PICTOGRAM_PATHS[o.pictogramIcon] ?? PICTOGRAM_PATHS.person
  // Size icons so `count` of them fill the row width and the row height.
  const labelW = o.showCategoryAxis ? Math.min(c.width * 0.3, Math.max(0, ...ds.categories.map((cat) => c.measure(cat.label)))) + c.fontSize : 0
  const valueW = o.showValues ? c.measure('100%', c.fontSize, 600) + c.fontSize : 0
  const plotW = Math.max(1, c.width - c.box.left - c.box.right - labelW - valueW)
  const plotH = Math.max(1, c.height - c.box.top - c.box.bottom)
  const size = Math.max(2, Math.min((plotW / count) * 0.82, (plotH / Math.max(1, ds.categories.length)) * 0.7))
  const common = {
    type: 'pictorialBar',
    symbol,
    // A fixed count spread over the max: the value series clips the same icons.
    symbolRepeat: count,
    symbolSize: [size, size],
    symbolBoundingData: max,
    symbolKeepAspect: true,
    barCategoryGap: '20%',
  }
  const valueLabels = s.values.map((v) => (isNum(v) ? (o.progressMax > 0 && o.progressMax !== 100 ? `${c.fmt(v)}/${c.fmt(max)}` : formatPercent(v / max)) : ''))
  return {
    grid: gridFromBox(c),
    xAxis: { type: 'value', min: 0, max, show: false },
    yAxis: [{ ...cats, axisLine: { show: false } }, rightLabels(c, valueLabels)],
    series: [
      {
        ...common,
        name: 'track',
        silent: true,
        z: 1,
        itemStyle: { color: o.trackColor },
        data: ds.categories.map(() => max),
      },
      {
        ...common,
        name: s.name,
        symbolClip: true,
        z: 2,
        data: s.values.map((v, i) => (isNum(v) ? { value: clamp(v, 0, max), itemStyle: { color: ds.categories[i].color } } : null)),
      },
    ],
  }
}
