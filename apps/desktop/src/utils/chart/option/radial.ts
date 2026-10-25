import { formatNumber, formatPercent } from '../format'
import { contrastInk, withAlpha } from '../palettes'
import {
  type Ctx,
  addText,
  fitSector,
  fitSectorInRect,
  layoutLegend,
  layoutTitle,
  plotCells,
  plotCircle,
  toEchartsAngle,
} from './context'
import { isNum, seriesLegend, tickFormatter, valueLabel } from './cartesian'
import { progressMaxOf } from './business'
import { buildHierarchy, readLinks } from './flow'

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v))

const niceCeil = (v: number) => {
  if (v <= 0) return 1
  const mag = 10 ** Math.floor(Math.log10(v))
  const norm = v / mag
  const nice = norm <= 1 ? 1 : norm <= 2 ? 2 : norm <= 2.5 ? 2.5 : norm <= 5 ? 5 : 10
  return nice * mag
}

/** Items for single-series circular charts: one per category with a positive value. */
const categoryItems = (c: Ctx) => {
  const s = c.ds.series[0]
  if (!s) return []
  return c.ds.categories
    .map((cat, i) => ({ name: cat.label, value: s.values[i], color: cat.color }))
    .filter((it): it is { name: string; value: number; color: string } => isNum(it.value) && it.value > 0)
}

// ─── Pie / donut / rose ───

export const pieLabelText = (mode: string, name: string, value: string, percent: string) => {
  switch (mode) {
    case 'value': return value
    case 'percent': return percent
    case 'label': return name
    case 'labelValue': return `${name}\n${value}`
    case 'labelPercent': return `${name}\n${percent}`
    default: return ''
  }
}

export const pieOption = (c: Ctx) => {
  const { o } = c
  const items = categoryItems(c)
  if (!items.length) return null
  const total = items.reduce((sum, it) => sum + it.value, 0)
  layoutTitle(c)
  layoutLegend(c, items.map((it) => ({ name: it.name, color: it.color })))

  const showLabels = o.pieLabels !== 'none' && !c.minimal
  const outside = showLabels && o.pieLabelPosition === 'outside'
  const sweep = clamp(o.sweep, 30, 360)
  const pct = (v: number) => formatPercent(v / total)
  // Outside labels need room around the circle.
  const labelW = outside
    ? Math.max(...items.map((it) => Math.max(...pieLabelText(o.pieLabels, it.name, c.fmt(it.value), pct(it.value)).split('\n').map((t) => c.measure(t)))))
    : 0
  // Labels sit beside the pie: they need their width at the sides, a line of text above and below.
  const lines = Math.max(1, ...items.map((it) => pieLabelText(o.pieLabels, it.name, '', '').split('\n').length))
  const margin = outside
    ? { x: Math.min(labelW + c.fontSize * 1.8, c.width * 0.3), y: c.fontSize * (0.9 + lines * 0.6) }
    : 0
  const { cx, cy, r } = fitSector(c, o.startAngle, sweep, 0.96, margin)
  const inner = clamp(o.innerRadius, 0, 0.95) * r
  const gapDeg = items.length > 1 ? (c.px(o.sliceGap) / Math.max(1, r)) * (180 / Math.PI) : 0

  const series: any = {
    type: 'pie',
    center: [cx, cy],
    radius: [inner, r],
    startAngle: toEchartsAngle(o.startAngle),
    clockwise: true,
    roseType: o.rose ? 'area' : undefined,
    padAngle: gapDeg,
    avoidLabelOverlap: true,
    minShowLabelAngle: 3,
    itemStyle: { borderRadius: inner > 0 ? c.px(o.cornerRadius) : 0 },
    label: {
      show: showLabels,
      position: outside ? 'outside' : 'inside',
      ...c.text(c.fontSize * 0.92, c.ink),
      formatter: (p: any) => pieLabelText(o.pieLabels, p.name, c.fmt(p.value), pct(p.value)),
      lineHeight: c.fontSize * 1.2,
    },
    labelLine: {
      show: outside,
      length: c.fontSize * 0.7,
      length2: c.fontSize * 0.9,
      lineStyle: { color: c.axisColor, width: Math.max(0.5, c.px(1)) },
    },
    data: items.map((it) => ({
      name: it.name,
      value: it.value,
      itemStyle: { color: it.color },
      ...(outside ? {} : { label: { color: contrastInk(it.color) } }),
    })),
  }
  if (sweep < 360) series.endAngle = toEchartsAngle(o.startAngle + sweep)

  if (o.showCenterTotal && !c.minimal && inner > 0) {
    // Half donuts keep their total above the flat edge.
    const half = sweep <= 200
    const valueSize = Math.min(inner * 0.55, c.fontSize * 2.4)
    addText(c, cx, half ? cy - valueSize * 0.9 : cy - valueSize * 0.15, c.fmt(total), { size: valueSize, weight: 700, color: o.textColor, align: 'center' })
    addText(c, cx, half ? cy - valueSize * 0.05 : cy + valueSize * 0.65, 'Total', { size: c.fontSize, color: c.muted, align: 'center' })
  }
  return { series: [series] }
}

// ─── Radial bar ───

export const radialBarOption = (c: Ctx) => {
  const { o, ds } = c
  const s = ds.series[0]
  if (!s) return null
  const cats = ds.categories.filter((_, i) => isNum(s.values[i]))
  const values = s.values.filter(isNum)
  if (!values.length) return null
  const max = progressMaxOf(c, values)
  const sweep = clamp(o.sweep, 30, 360)
  layoutTitle(c)
  layoutLegend(c, cats.map((cat) => ({ name: cat.label, color: cat.color })))
  const { cx, cy, r } = fitSector(c, o.startAngle, sweep, 0.95)
  const r0 = r * 0.22
  const angleMax = (max * 360) / sweep
  const gap = `${Math.round(clamp(1 - o.thickness * 3, 0.05, 0.9) * 100)}%`

  // Each ring's name sits just before where the ring starts.
  if (o.showCategoryAxis && !c.minimal) {
    const theta = (o.startAngle * Math.PI) / 180
    const back = { x: -Math.cos(theta), y: -Math.sin(theta) }
    const band = (r - r0) / cats.length
    const align = back.x < -0.3 ? 'right' : back.x > 0.3 ? 'left' : 'center'
    cats.forEach((cat, i) => {
      const ri = r - (i + 0.5) * band
      const x = cx + ri * Math.sin(theta) + back.x * c.fontSize * 0.5
      const y = cy - ri * Math.cos(theta) + back.y * c.fontSize * 0.5
      addText(c, x, y, cat.label, { size: Math.min(c.fontSize * 0.9, band * 0.8), color: c.ink, align, maxWidth: c.width * 0.3 })
    })
  }

  return {
    polar: { center: [cx, cy], radius: [r0, r] },
    angleAxis: { type: 'value', min: 0, max: angleMax, startAngle: toEchartsAngle(o.startAngle), clockwise: true, show: false },
    radiusAxis: {
      type: 'category',
      data: cats.map((cat) => cat.label),
      inverse: true,
      axisLine: { show: false },
      axisTick: { show: false },
      axisLabel: { show: false },
    },
    series: [
      {
        type: 'bar',
        coordinateSystem: 'polar',
        silent: true,
        barCategoryGap: gap,
        barGap: '-100%',
        roundCap: true,
        z: 1,
        itemStyle: { color: o.trackColor },
        data: cats.map(() => max),
      },
      {
        type: 'bar',
        coordinateSystem: 'polar',
        name: s.name,
        barCategoryGap: gap,
        barGap: '-100%',
        roundCap: true,
        z: 2,
        data: cats.map((cat, i) => ({ value: clamp(values[i], 0, max), itemStyle: { color: cat.color } })),
        label: valueLabel(c, {
          position: 'end',
          formatter: (p: any) => (c.o.progressMax === 100 ? `${formatNumber(p.value, {}, { bare: true })}%` : c.fmt(p.value)),
        }),
      },
    ],
  }
}

// ─── Polar column ───

export const polarBarOption = (c: Ctx) => {
  const { o, ds } = c
  const stacked = o.stack !== 'none'
  layoutTitle(c)
  layoutLegend(c, seriesLegend(c))
  const labelRoom = o.showCategoryAxis && !c.minimal ? c.fontSize * 2.4 : 0
  const { cx, cy, r } = plotCircle(c)
  const radius = Math.max(4, r - labelRoom)
  const values = ds.series.flatMap((s) => s.values)
  return {
    polar: { center: [cx, cy], radius: [radius * 0.08, radius] },
    angleAxis: {
      type: 'category',
      data: ds.categories.map((cat) => cat.label),
      startAngle: 90 + 180 / Math.max(1, ds.categories.length),
      axisLine: { show: o.showAxisLine, lineStyle: { color: c.axisColor } },
      axisTick: { show: false },
      axisLabel: { show: o.showCategoryAxis && !c.minimal, ...c.text(), margin: c.fontSize * 0.5 },
      splitLine: { show: o.showGrid, lineStyle: { color: o.gridColor } },
    },
    radiusAxis: {
      type: 'value',
      min: o.valueMin ?? undefined,
      max: o.valueMax ?? undefined,
      splitNumber: o.tickCount,
      axisLine: { show: false },
      axisTick: { show: false },
      axisLabel: { show: o.showValueAxis && !c.minimal, ...c.text(c.fontSize * 0.85), formatter: tickFormatter(c, values) },
      splitLine: { show: o.showGrid, lineStyle: { color: o.gridColor } },
      z: 10,
    },
    series: ds.series.map((s) => ({
      type: 'bar',
      coordinateSystem: 'polar',
      name: s.name,
      stack: stacked ? 'total' : undefined,
      data: s.values,
      itemStyle: { color: s.color, borderRadius: c.px(o.cornerRadius) * 0.5 },
      label: valueLabel(c, { position: 'middle', formatter: (p: any) => c.fmt(p.value), color: contrastInk(s.color) }),
    })),
  }
}

// ─── Radar ───

export const radarOption = (c: Ctx) => {
  const { o, ds } = c
  const values = ds.series.flatMap((s) => s.values).filter(isNum)
  if (!values.length || ds.categories.length < 3) return null
  layoutTitle(c)
  layoutLegend(c, seriesLegend(c, o.radarFill ? 'square' : 'line'))
  const max = o.valueMax ?? niceCeil(Math.max(...values))
  const min = o.valueMin ?? (Math.min(...values) < 0 ? -niceCeil(-Math.min(...values)) : 0)
  const labelW = o.showCategoryAxis && !c.minimal ? Math.min(c.width * 0.22, Math.max(...ds.categories.map((cat) => c.measure(cat.label)))) : 0
  const { cx, cy, r } = plotCircle(c, 1)
  const radius = Math.max(4, Math.min(r - c.fontSize * 1.2, r - labelW * 0.55) * 0.98)
  return {
    radar: {
      center: [cx, cy],
      radius,
      shape: o.radarShape,
      splitNumber: Math.max(1, o.tickCount),
      startAngle: 90,
      axisName: { show: o.showCategoryAxis && !c.minimal, ...c.text(c.fontSize, c.ink) },
      axisNameGap: c.fontSize * 0.5,
      splitLine: { show: o.showGrid, lineStyle: { color: o.gridColor, width: Math.max(0.5, c.px(1)) } },
      splitArea: { show: false },
      axisLine: { show: o.showAxisLine, lineStyle: { color: o.gridColor, width: Math.max(0.5, c.px(1)) } },
      axisLabel: { show: false },
      indicator: ds.categories.map((cat) => ({ name: cat.label, max, min })),
    },
    series: [{
      type: 'radar',
      symbol: o.showPoints ? 'circle' : 'none',
      symbolSize: c.px(o.pointSize) * 0.85,
      data: ds.series.map((s) => ({
        name: s.name,
        value: s.values.map((v) => (isNum(v) ? v : 0)),
        lineStyle: { color: s.color, width: c.px(o.lineWidth) },
        itemStyle: { color: s.color, borderColor: c.ring, borderWidth: Math.max(1, c.px(1.5)) },
        areaStyle: o.radarFill ? { color: withAlpha(s.color, 0.2) } : undefined,
        label: valueLabel(c, { formatter: (p: any) => c.fmt(p.value) }),
      })),
    }],
  }
}

// ─── Gauge ───

export const gaugeOption = (c: Ctx) => {
  const { o, ds } = c
  const s = ds.series[0]
  if (!s) return null
  const items = ds.categories.map((cat, i) => ({ cat, v: s.values[i] })).filter((it) => isNum(it.v)) as { cat: typeof ds.categories[number]; v: number }[]
  if (!items.length) return null
  const min = o.valueMin ?? 0
  const max = o.progressMax > 0 ? o.progressMax : o.valueMax ?? niceCeil(Math.max(...items.map((it) => it.v)))
  const sweep = clamp(o.sweep, 90, 360)
  const half = sweep <= 200
  layoutTitle(c)
  const cells = plotCells(c, items.length)
  const series = items.map((it, i) => {
    const cell = cells[i]
    const titleRoom = c.minimal ? 0 : c.fontSize * 1.8
    const { cx, cy, r } = fitSectorInRect({ ...cell, h: cell.h - (half ? titleRoom : 0) }, -sweep / 2, sweep, 0.9)
    const thick = r * clamp(o.thickness, 0.04, 0.5)
    const valueSize = Math.min(r * 0.32, c.fontSize * 2.2)
    // Half dials read the value inside the arc; full dials point a needle at it.
    const needle = !half
    return {
      type: 'gauge',
      center: [cx, cy],
      radius: r,
      startAngle: 90 + sweep / 2,
      endAngle: 90 - sweep / 2,
      min,
      max,
      splitNumber: Math.max(1, o.tickCount),
      progress: { show: true, width: thick, roundCap: true, itemStyle: { color: it.cat.color } },
      axisLine: { roundCap: true, lineStyle: { width: thick, color: [[1, o.trackColor]] } },
      pointer: { show: needle, length: '62%', width: Math.max(2, r * 0.05), offsetCenter: [0, 0], itemStyle: { color: o.textColor } },
      anchor: { show: needle, size: Math.max(4, r * 0.12), itemStyle: { color: o.textColor } },
      axisTick: { show: false },
      splitLine: { show: false },
      axisLabel: {
        show: o.showValueAxis && !c.minimal,
        distance: thick + c.fontSize * 0.35,
        ...c.text(c.fontSize * 0.8),
        formatter: (v: number) => (Math.abs(v - min) < 1e-9 || Math.abs(v - max) < 1e-9 ? c.fmt(v) : ''),
      },
      title: {
        show: !c.minimal,
        offsetCenter: [0, half ? c.fontSize * 0.9 : r * 0.62],
        ...c.text(c.fontSize, c.muted),
      },
      detail: {
        show: o.showValues && !c.minimal,
        valueAnimation: false,
        offsetCenter: [0, half ? -valueSize * 0.55 : r * 0.34],
        formatter: (v: number) => c.fmt(v),
        ...c.text(valueSize, o.textColor, 700),
      },
      data: [{ value: clamp(it.v, min, max), name: it.cat.label }],
    }
  })
  return { series }
}

// ─── Progress ring ───

export const progressRingOption = (c: Ctx) => {
  const { o, ds } = c
  const s = ds.series[0]
  if (!s) return null
  const items = ds.categories.map((cat, i) => ({ cat, v: s.values[i] })).filter((it) => isNum(it.v)) as { cat: typeof ds.categories[number]; v: number }[]
  if (!items.length) return null
  const max = progressMaxOf(c, items.map((it) => it.v))
  layoutTitle(c)
  const cells = plotCells(c, items.length)
  const series = items.map((it, i) => {
    const cell = cells[i]
    const titleRoom = c.minimal ? 0 : c.fontSize * 2
    const r = Math.max(4, (Math.min(cell.w, cell.h - titleRoom) / 2) * 0.9)
    const cx = cell.x + cell.w / 2
    const cy = cell.y + (cell.h - titleRoom) / 2
    const thick = r * clamp(o.thickness, 0.04, 0.5)
    return {
      type: 'gauge',
      center: [cx, cy],
      radius: r,
      startAngle: 90,
      endAngle: -270,
      min: 0,
      max,
      pointer: { show: false },
      progress: { show: true, width: thick, roundCap: true, overlap: false, itemStyle: { color: it.cat.color } },
      axisLine: { lineStyle: { width: thick, color: [[1, o.trackColor]] } },
      axisTick: { show: false },
      splitLine: { show: false },
      axisLabel: { show: false },
      title: { show: !c.minimal, offsetCenter: [0, r + c.fontSize * 1.1], ...c.text(c.fontSize, c.ink) },
      detail: {
        show: o.showValues && !c.minimal,
        valueAnimation: false,
        offsetCenter: [0, 0],
        formatter: (v: number) => formatPercent(v / max),
        ...c.text(Math.min(r * 0.42, c.fontSize * 2.4), o.textColor, 700),
      },
      data: [{ value: clamp(it.v, 0, max), name: it.cat.label }],
    }
  })
  return { series }
}

// ─── Sunburst ───

export const sunburstOption = (c: Ctx) => {
  const { o } = c
  const tree = buildHierarchy(c)
  if (!tree.length) return null
  layoutTitle(c)
  const { cx, cy, r } = plotCircle(c, 0.98)
  const style = (nodes: any[]): any[] => nodes.map((n) => ({
    ...n,
    label: { color: contrastInk(n.itemStyle?.color ?? '#888') },
    children: n.children ? style(n.children) : undefined,
  }))
  return {
    series: [{
      type: 'sunburst',
      center: [cx, cy],
      radius: [clamp(o.innerRadius, 0, 0.8) * r, r],
      startAngle: toEchartsAngle(o.startAngle),
      sort: undefined,
      nodeClick: false,
      data: style(tree),
      itemStyle: { borderColor: c.ring, borderWidth: Math.max(0.5, c.px(o.sliceGap)), borderRadius: c.px(o.cornerRadius) * 0.5 },
      label: {
        show: !c.minimal,
        rotate: 'radial',
        minAngle: 6,
        ...c.text(c.fontSize * 0.85, '#ffffff'),
        formatter: (p: any) => (o.showValues ? `${p.name}\n${c.fmt(p.value)}` : p.name),
      },
    }],
  }
}

// ─── Chord ───

export const chordOption = (c: Ctx) => {
  const { o } = c
  const { nodes, links } = readLinks(c)
  if (!links.length) return null
  layoutTitle(c)
  layoutLegend(c, nodes.map((n) => ({ name: n.name, color: n.color })))
  const labelW = c.minimal ? 0 : Math.min(c.width * 0.2, Math.max(...nodes.map((n) => c.measure(n.name, c.fontSize * 0.9)))) + c.fontSize
  const { cx, cy, w, h } = plotCircle(c, 1)
  // Names need their width at the sides but only a line of text above and below.
  const radius = Math.max(4, Math.min(w / 2 - labelW, h / 2 - (c.minimal ? 0 : c.fontSize * 1.8)))
  return {
    series: [{
      type: 'chord',
      center: [cx, cy],
      radius: [radius * 0.9, radius],
      startAngle: toEchartsAngle(o.startAngle),
      clockwise: true,
      padAngle: 3,
      data: nodes.map((n) => ({ name: n.name, itemStyle: { color: n.color } })),
      links: links.map((l) => ({ source: l.source, target: l.target, value: l.value })),
      lineStyle: { color: 'source', opacity: 0.45 },
      itemStyle: { borderRadius: c.px(2) },
      label: {
        show: !c.minimal,
        position: 'outside',
        ...c.text(c.fontSize * 0.9, c.ink),
        formatter: (p: any) => (o.showValues && isNum(p.value) ? `${p.name} ${c.fmt(p.value)}` : p.name),
      },
    }],
  }
}
