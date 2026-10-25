import chroma from 'chroma-js'
import { filledRows, parseNumber, textColumns, usedNumberColumns } from '../data'
import { formatPercent } from '../format'
import { contrastInk, paletteColor } from '../palettes'
import { type Ctx, layoutLegend, layoutTitle } from './context'
import { isNum, seriesLegend, tickFormatter } from './cartesian'

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v))

/** Lighter shade per level so nested items stay readable on their parent's hue. */
export const tintLevel = (color: string, depth: number, sibling = 0) => {
  if (!depth) return color
  try {
    return chroma.mix(color, '#ffffff', clamp(0.18 * depth + 0.07 * (sibling % 3), 0, 0.7), 'lab').hex()
  } catch {
    return color
  }
}

export interface TreeNode {
  name: string
  value?: number
  children?: TreeNode[]
  itemStyle?: { color: string; borderColor?: string }
}

const rowsInUse = (c: Ctx) => {
  const excluded = new Set(c.spec.selection.excludedRows)
  return filledRows(c.spec.data).filter((r) => !excluded.has(r))
}

/** Text columns are levels; the first numeric column sizes the leaves. */
export const buildHierarchy = (c: Ctx): TreeNode[] => {
  const { data, selection, options } = c.spec
  const levels = textColumns(data, selection)
  const valueCol = usedNumberColumns(data, selection)[0]
  if (!levels.length || valueCol === undefined) return []
  const roots: TreeNode[] = []
  for (const r of rowsInUse(c)) {
    const value = parseNumber(data.rows[r]?.[valueCol] ?? '')
    if (!isNum(value) || value <= 0) continue
    const path: string[] = []
    for (const col of levels) {
      const name = (data.rows[r]?.[col] ?? '').trim()
      if (!name) break
      path.push(name)
    }
    if (!path.length) continue
    let siblings = roots
    path.forEach((name, depth) => {
      let node = siblings.find((n) => n.name === name)
      if (!node) {
        node = { name }
        siblings.push(node)
      }
      if (depth === path.length - 1) {
        node.value = (node.value ?? 0) + value
      } else {
        node.children = node.children ?? []
        siblings = node.children
      }
    })
  }
  const paint = (nodes: TreeNode[], base: string | null, depth: number) => {
    nodes.forEach((node, i) => {
      const color = base === null ? options.colors?.[node.name] || paletteColor(options.palette, i) : tintLevel(base, depth, i)
      node.itemStyle = { color, borderColor: color }
      // A node with children is sized by them.
      if (node.children?.length) {
        delete node.value
        paint(node.children, base ?? color, depth + 1)
      }
    })
  }
  paint(roots, null, 0)
  return roots
}

const treeDepth = (nodes: TreeNode[]): number =>
  nodes.length ? 1 + Math.max(...nodes.map((n) => (n.children ? treeDepth(n.children) : 0))) : 0

export interface FlowNode {
  name: string
  color: string
}

/** From / To / value rows, duplicates summed. */
export const readLinks = (c: Ctx) => {
  const { data, selection, options } = c.spec
  const [fromCol, toCol] = textColumns(data, selection)
  const valueCol = usedNumberColumns(data, selection)[0]
  const nodes: FlowNode[] = []
  const links: { source: string; target: string; value: number }[] = []
  if (fromCol === undefined || toCol === undefined) return { nodes, links }
  const addNode = (name: string) => {
    if (!nodes.some((n) => n.name === name)) {
      nodes.push({ name, color: options.colors?.[name] || paletteColor(options.palette, nodes.length) })
    }
  }
  for (const r of rowsInUse(c)) {
    const source = (data.rows[r]?.[fromCol] ?? '').trim()
    const target = (data.rows[r]?.[toCol] ?? '').trim()
    const value = valueCol === undefined ? 1 : parseNumber(data.rows[r]?.[valueCol] ?? '')
    if (!source || !target || source === target || !isNum(value) || value <= 0) continue
    addNode(source)
    addNode(target)
    const existing = links.find((l) => l.source === source && l.target === target)
    if (existing) existing.value += value
    else links.push({ source, target, value })
  }
  return { nodes, links }
}

export const hasCycle = (links: { source: string; target: string }[]) => {
  const next = new Map<string, string[]>()
  links.forEach((l) => next.set(l.source, [...(next.get(l.source) ?? []), l.target]))
  const state = new Map<string, 1 | 2>()
  const visit = (node: string): boolean => {
    if (state.get(node) === 1) return true
    if (state.get(node) === 2) return false
    state.set(node, 1)
    for (const to of next.get(node) ?? []) if (visit(to)) return true
    state.set(node, 2)
    return false
  }
  return [...next.keys()].some(visit)
}

// ─── Funnel / pyramid ───

export const funnelOption = (c: Ctx) => {
  const { o, ds } = c
  const s = ds.series[0]
  if (!s) return null
  const items = ds.categories
    .map((cat, i) => ({ name: cat.label, value: s.values[i], color: cat.color }))
    .filter((it): it is { name: string; value: number; color: string } => isNum(it.value) && it.value >= 0)
  if (!items.length) return null
  const pyramid = o.funnelShape === 'pyramid'
  const first = items[0].value || 1
  const total = items.reduce((sum, it) => sum + it.value, 0) || 1
  const share = (v: number) => formatPercent(pyramid ? v / total : v / first)
  const labelOf = (name: string, v: number) => (o.showValues ? `${name}  ${c.fmt(v)} · ${share(v)}` : name)

  layoutTitle(c)
  layoutLegend(c, items.map((it) => ({ name: it.name, color: it.color })))
  const w = Math.max(1, c.width - c.box.left - c.box.right)
  const h = Math.max(1, c.height - c.box.top - c.box.bottom)
  const labelW = c.minimal ? 0 : Math.min(w * 0.45, Math.max(...items.map((it) => c.measure(labelOf(it.name, it.value)))) + c.fontSize * 1.8)
  return {
    series: [{
      type: 'funnel',
      left: c.box.left,
      top: c.box.top,
      width: Math.max(1, w - labelW),
      height: h,
      sort: pyramid ? 'ascending' : 'none',
      gap: Math.max(0, c.px(o.sliceGap)),
      minSize: pyramid ? '0%' : '14%',
      maxSize: '100%',
      funnelAlign: 'center',
      label: {
        show: !c.minimal,
        position: 'right',
        ...c.text(c.fontSize * 0.92, c.ink),
        formatter: (p: any) => labelOf(p.name, p.value),
      },
      labelLine: { show: !c.minimal, length: c.fontSize * 0.8, lineStyle: { color: c.axisColor, width: Math.max(0.5, c.px(1)) } },
      itemStyle: { borderWidth: 0 },
      data: items.map((it) => ({ name: it.name, value: it.value, itemStyle: { color: it.color } })),
    }],
  }
}

// ─── Treemap ───

export const treemapOption = (c: Ctx) => {
  const { o } = c
  const tree = buildHierarchy(c)
  if (!tree.length) return null
  const depth = treeDepth(tree)
  layoutTitle(c)
  layoutLegend(c, tree.map((n) => ({ name: n.name, color: n.itemStyle!.color })))
  const gap = Math.max(1, c.px(o.sliceGap))
  const withLabels = (nodes: TreeNode[]): any[] => nodes.map((n) => ({
    ...n,
    label: { color: contrastInk(n.itemStyle!.color) },
    upperLabel: { color: contrastInk(n.itemStyle!.color) },
    children: n.children ? withLabels(n.children) : undefined,
  }))
  return {
    series: [{
      type: 'treemap',
      left: c.box.left,
      top: c.box.top,
      right: c.box.right,
      bottom: c.box.bottom,
      roam: false,
      nodeClick: false,
      breadcrumb: { show: false },
      visibleMin: 0,
      squareRatio: (1 + Math.sqrt(5)) / 2,
      label: {
        show: !c.minimal,
        position: 'insideTopLeft',
        ...c.text(c.fontSize * 0.92, '#ffffff'),
        lineHeight: c.fontSize * 1.25,
        padding: c.fontSize * 0.35,
        overflow: 'truncate',
        formatter: (p: any) => (o.showValues && isNum(p.value) ? `${p.name}\n${c.fmt(p.value)}` : p.name),
      },
      upperLabel: {
        show: depth > 1 && !c.minimal,
        height: c.fontSize * 1.7,
        ...c.text(c.fontSize * 0.85, '#ffffff', 600),
        overflow: 'truncate',
        // Group headers have one line: name and total side by side.
        formatter: (p: any) => (o.showValues && isNum(p.value) ? `${p.name}  ${c.fmt(p.value)}` : p.name),
      },
      itemStyle: { gapWidth: gap, borderWidth: 0, borderRadius: Math.min(c.px(o.cornerRadius), c.px(6)) },
      levels: depth > 1
        ? [{ itemStyle: { borderWidth: 0, gapWidth: gap * 2 } }, { itemStyle: { borderWidth: gap, gapWidth: gap } }]
        : undefined,
      data: withLabels(tree),
    }],
  }
}

// ─── Sankey ───

export const sankeyOption = (c: Ctx) => {
  const { o } = c
  const { nodes, links } = readLinks(c)
  if (!links.length) return null
  if (hasCycle(links)) return { message: 'Sankey flows can’t loop back to an earlier step. Remove the loop, or switch to a chord chart.' }
  layoutTitle(c)
  // A node's size is the larger of what flows in and what flows out.
  const inflow = new Map<string, number>()
  const outflow = new Map<string, number>()
  links.forEach((l) => {
    outflow.set(l.source, (outflow.get(l.source) ?? 0) + l.value)
    inflow.set(l.target, (inflow.get(l.target) ?? 0) + l.value)
  })
  const totals = new Map(nodes.map((n) => [n.name, Math.max(inflow.get(n.name) ?? 0, outflow.get(n.name) ?? 0)]))
  const labelOf = (name: string, v?: number) => (o.showValues && isNum(v) ? `${name}  ${c.fmt(v)}` : name)
  const labelW = c.minimal ? 0 : Math.min(c.width * 0.3, Math.max(...nodes.map((n) => c.measure(labelOf(n.name, totals.get(n.name)), c.fontSize * 0.9)))) + c.fontSize
  return {
    series: [{
      type: 'sankey',
      left: c.box.left,
      top: c.box.top,
      right: c.box.right + labelW,
      bottom: c.box.bottom,
      nodeWidth: Math.max(4, c.fontSize * 0.9),
      nodeGap: Math.max(2, c.fontSize * 0.7),
      nodeAlign: 'justify',
      layoutIterations: 32,
      draggable: false,
      data: nodes.map((n) => ({ name: n.name, itemStyle: { color: n.color, borderWidth: 0 } })),
      links,
      lineStyle: { color: 'gradient', opacity: 0.35, curveness: 0.5 },
      label: {
        show: !c.minimal,
        position: 'right',
        ...c.text(c.fontSize * 0.9, c.ink),
        formatter: (p: any) => labelOf(p.name, p.value),
      },
    }],
  }
}

// ─── Parallel coordinates ───

export const parallelOption = (c: Ctx) => {
  const { o, ds } = c
  if (ds.categories.length < 2 || !ds.series.length) return null
  layoutTitle(c)
  layoutLegend(c, seriesLegend(c, 'line'))
  const values = ds.series.flatMap((s) => s.values)
  return {
    parallel: {
      left: c.box.left + c.fontSize,
      right: c.box.right + c.fontSize * 2,
      top: c.box.top + c.fontSize * 1.8,
      bottom: c.box.bottom + c.fontSize * 0.5,
      parallelAxisDefault: {
        type: 'value',
        scale: true,
        nameLocation: 'end',
        nameGap: c.fontSize * 0.7,
        nameTextStyle: c.text(c.fontSize, c.axisTitleInk, 600),
        axisLine: { lineStyle: { color: c.axisColor, width: Math.max(0.5, c.px(1)) } },
        axisTick: { show: false },
        axisLabel: { show: o.showValueAxis && !c.minimal, ...c.text(c.fontSize * 0.82), formatter: tickFormatter(c, values) },
        splitLine: { show: false },
      },
    },
    parallelAxis: ds.categories.map((cat, i) => ({ dim: i, name: c.minimal ? '' : cat.label })),
    series: ds.series.map((s) => ({
      type: 'parallel',
      name: s.name,
      smooth: false,
      lineStyle: { color: s.color, width: Math.max(1, c.px(o.lineWidth)), opacity: 0.9 },
      data: [s.values.map((v) => (isNum(v) ? v : '-'))],
    })),
  }
}
