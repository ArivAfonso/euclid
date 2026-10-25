import { describe, expect, it } from 'vitest'
import {
  CHART_PRESETS,
  buildChartOption,
  buildDataset,
  createChartSpec,
  deleteColumns,
  deletionMap,
  formatNumber,
  insertColumns,
  insertionMap,
  matrixToData,
  parseDelimited,
  parseNumber,
  pasteMatrix,
  remapSelection,
  sortRowsBy,
  switchChartPreset,
  transposeData,
} from '@/utils/chart'
import { renderChartSVG } from '@/utils/chart/engine'
import { waterfallSteps } from '@/utils/chart/option/business'
import { boxStats, histogramBins, linearFit } from '@/utils/chart/option/stats'

describe('parseNumber', () => {
  it.each([
    ['1,234.5', 1234.5],
    ['$12k', 12000],
    ['45%', 45],
    ['(300)', -300],
    ['1.234,56', 1234.56],
    ['−7', -7],
    ['€ 2.5M', 2500000],
    ['1,5', 1.5],
    ['12,34,567', 1234567],
    ['.5', 0.5],
    ['+3', 3],
  ])('reads %s', (raw, expected) => {
    expect(parseNumber(raw)).toBeCloseTo(expected)
  })

  it.each(['', 'abc', '2024-01-05', '1,2,3', '12 apples'])('rejects %s', (raw) => {
    expect(parseNumber(raw)).toBeNull()
  })
})

describe('formatNumber', () => {
  it('groups thousands and drops trailing zeros', () => {
    expect(formatNumber(1234.5)).toBe('1,234.5')
    expect(formatNumber(2)).toBe('2')
  })
  it('applies prefix, suffix, decimals and compact notation', () => {
    expect(formatNumber(-1500, { prefix: '$' })).toBe('-$1,500')
    expect(formatNumber(1500, { compact: true })).toBe('1.5K')
    expect(formatNumber(999960, { compact: true })).toBe('1M')
    expect(formatNumber(3.14159, { decimals: 2, suffix: ' kg' })).toBe('3.14 kg')
  })
})

describe('delimited text', () => {
  it('parses quoted CSV with embedded commas, quotes and newlines', () => {
    const rows = parseDelimited('Name,Note\n"Smith, J","said ""hi""\nthen left"\nLee,ok\n')
    expect(rows).toEqual([['Name', 'Note'], ['Smith, J', 'said "hi"\nthen left'], ['Lee', 'ok']])
  })
  it('detects tabs and semicolons', () => {
    expect(parseDelimited('a\tb\n1\t2')).toEqual([['a', 'b'], ['1', '2']])
    expect(parseDelimited('a;b\n1,5;2')).toEqual([['a', 'b'], ['1,5', '2']])
  })
  it('uses the first row as a header only when it holds no numbers', () => {
    expect(matrixToData([['Month', 'Sales'], ['Jan', '10']]).headers).toEqual(['Month', 'Sales'])
    const noHeader = matrixToData([['Jan', '10'], ['Feb', '20']])
    expect(noHeader.headers).toEqual(['Label', 'Series 1'])
    expect(noHeader.rows).toHaveLength(2)
  })
})

describe('buildDataset', () => {
  const spec = createChartSpec('column-grouped')

  it('reads the label column as categories and numeric columns as series', () => {
    const ds = buildDataset(spec)
    expect(ds.categories.map((c) => c.label)).toEqual(['January', 'February', 'March', 'April', 'May'])
    expect(ds.series.map((s) => s.name)).toEqual(['MRR Current', 'MRR Previous'])
    expect(ds.series[0].values[3]).toBe(185)
  })

  it('keeps a series color when another series is hidden', () => {
    const before = buildDataset(spec).series[1].color
    const hidden = buildDataset({ ...spec, selection: { ...spec.selection, excludedColumns: [1] } })
    expect(hidden.series).toHaveLength(1)
    expect(hidden.series[0].color).toBe(before)
  })

  it('reads series from rows when asked', () => {
    const ds = buildDataset({ ...spec, selection: { ...spec.selection, seriesInRows: true } })
    expect(ds.series.map((s) => s.name)).toEqual(['January', 'February', 'March', 'April', 'May'])
    expect(ds.categories.map((c) => c.label)).toEqual(['MRR Current', 'MRR Previous'])
  })

  it('sorts categories by total', () => {
    const ds = buildDataset({ ...spec, options: { ...spec.options, sort: 'desc' } })
    expect(ds.categories[0].label).toBe('April')
  })
})

describe('grid edits', () => {
  it('pastes a block, growing the grid', () => {
    const data = pasteMatrix({ headers: ['A'], rows: [['1']] }, 0, 0, [['x', 'y'], ['z', 'w']])
    expect(data.headers).toHaveLength(2)
    expect(data.rows).toEqual([['x', 'y'], ['z', 'w']])
  })

  it('keeps the selection pointing at the same columns', () => {
    const selection = { labelColumn: 1, excludedColumns: [2], excludedRows: [], seriesInRows: false }
    const inserted = remapSelection(selection, { columns: insertionMap(3, 0, 1) })
    expect(inserted.labelColumn).toBe(2)
    expect(inserted.excludedColumns).toEqual([3])
    const deleted = remapSelection(selection, { columns: deletionMap(3, 2, 2) })
    expect(deleted.excludedColumns).toEqual([])
    expect(insertColumns({ headers: ['a', 'b'], rows: [['1', '2']] }, 1).rows[0]).toEqual(['1', '', '2'])
    expect(deleteColumns({ headers: ['a', 'b'], rows: [['1', '2']] }, 0, 0).headers).toEqual(['b'])
  })

  it('transposes and sorts', () => {
    const t = transposeData({ headers: ['M', 'A'], rows: [['Jan', '1'], ['Feb', '2']] })
    expect(t).toEqual({ headers: ['M', 'Jan', 'Feb'], rows: [['A', '1', '2']] })
    const sorted = sortRowsBy({ headers: ['n'], rows: [['10'], ['9'], [''], ['100']] }, 0, 'asc')
    expect(sorted.rows.map((r) => r[0])).toEqual(['9', '10', '100', ''])
  })
})

describe('chart math', () => {
  it('runs a waterfall with subtotals and a final total', () => {
    const steps = waterfallSteps(['Start', 'Gain', 'Subtotal', 'Loss'], [100, 50, null, -30], true)
    expect(steps.map((s) => [s.kind, s.start, s.end])).toEqual([
      ['up', 0, 100], ['up', 100, 150], ['total', 0, 150], ['down', 150, 120], ['total', 0, 120],
    ])
  })

  it('bins on round edges', () => {
    const bins = histogramBins([1, 2, 3, 14, 19], 4)
    expect(bins.step).toBe(5)
    expect(bins.edges[0]).toBe(0)
    expect(bins.edges[bins.edges.length - 1]).toBeGreaterThan(19)
  })

  it('computes quartiles and outliers', () => {
    const stats = boxStats([1, 2, 3, 4, 5, 6, 7, 8, 100])
    expect(stats.median).toBe(5)
    expect(stats.outliers).toEqual([100])
    expect(stats.max).toBe(8)
  })

  it('fits a line', () => {
    expect(linearFit([[0, 1], [1, 3], [2, 5]])).toEqual({ a: 1, b: 2 })
  })
})

describe('every chart type renders', () => {
  it.each(CHART_PRESETS.map((p) => [p.id]))('%s', (id) => {
    const spec = createChartSpec(id, { width: 640 })
    const option = buildChartOption(spec, { width: 640, height: 480 })
    const message = (option.graphic as any[]).map((g) => g.style?.text).filter(Boolean).join(' ')
    expect(message).not.toMatch(/can’t be drawn|Type numbers|Add /)
    const svg = renderChartSVG(spec, { width: 640, height: 480 })
    expect(svg.startsWith('<svg')).toBe(true)
    expect(svg).toMatch(/<path|<rect/)
  })

  it('keeps data and theme when switching type', () => {
    const spec = createChartSpec('column-stacked')
    spec.options.palette = 'sunset'
    spec.data.rows[0][1] = '999'
    const next = switchChartPreset(spec, 'line-smooth')
    expect(next.kind).toBe('line')
    expect(next.options.stack).toBe('none')
    expect(next.options.curve).toBe('smooth')
    expect(next.options.palette).toBe('sunset')
    expect(next.data.rows[0][1]).toBe('999')
  })

  it('explains what is missing instead of drawing garbage', () => {
    const spec = createChartSpec('sankey', { data: { headers: ['A', 'B'], rows: [['1', '2']] } })
    const option = buildChartOption(spec, { width: 400, height: 300 })
    expect((option.graphic as any[])[0].style.text).toMatch(/From and To/)
  })
})

describe('gridlines', () => {
  const axis = (a: any) => (Array.isArray(a) ? a[0] : a)
  const axes = (spec: ReturnType<typeof createChartSpec>) => {
    const option = buildChartOption(spec, { width: 640, height: 480 })
    return { x: axis(option.xAxis), y: axis(option.yAxis) }
  }

  it('adds category gridlines only when asked', () => {
    const spec = createChartSpec('line-smooth')
    expect(axes(spec).x.splitLine.show).toBe(false)
    expect(axes(spec).y.splitLine.show).toBe(true)
    spec.options.showCategoryGrid = true
    expect(axes(spec).x.splitLine.show).toBe(true)
  })

  it('puts them on the vertical axis of a sideways bar chart', () => {
    const spec = createChartSpec('column')
    spec.options.orientation = 'horizontal'
    spec.options.showCategoryGrid = true
    spec.options.showGrid = false
    const { x, y } = axes(spec)
    expect(y.type).toBe('category')
    expect(y.splitLine.show).toBe(true)
    expect(x.splitLine.show).toBe(false)
  })
})
