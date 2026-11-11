import { describe, expect, it } from 'vitest'
import {
  CROP_MARK_SPACE_MM,
  MARGIN_MM,
  MAX_RENDER_PIXELS,
  computeSheetLayout,
  cropMarkLines,
  designSizeMm,
  nativePageSize,
  parsePageRange,
  renderScale,
  type LayoutOptions,
} from '@/utils/print/printLayout'

const options = (overrides: Partial<LayoutOptions> = {}): LayoutOptions => ({
  paper: 'a4',
  orientation: 'auto',
  margin: 'none',
  scale: 'fit',
  cropMarks: false,
  ...overrides,
})

describe('designSizeMm', () => {
  it('uses the editor’s 300 DPI convention, so an A4 design is 210 × 297 mm', () => {
    const size = designSizeMm({ width: 2480.315, height: 3507.874 })
    expect(size.width).toBeCloseTo(210, 1)
    expect(size.height).toBeCloseTo(297, 1)
  })
})

describe('computeSheetLayout', () => {
  it('fits a square design to the narrow side of A4, centred vertically', () => {
    const layout = computeSheetLayout({ width: 100, height: 100 }, options())
    expect(layout.sheet).toEqual({ width: 210, height: 297 })
    expect(layout.landscape).toBe(false)
    expect(layout.image.width).toBeCloseTo(210)
    expect(layout.image.x).toBeCloseTo(0)
    expect(layout.image.y).toBeCloseTo((297 - 210) / 2)
    // Nothing is cropped: the trim box is the whole image
    expect(layout.trim.width).toBeCloseTo(layout.image.width)
    expect(layout.trim.height).toBeCloseTo(layout.image.height)
  })

  it('turns the paper for a wide design when orientation is auto', () => {
    const layout = computeSheetLayout({ width: 300, height: 100 }, options())
    expect(layout.landscape).toBe(true)
    expect(layout.sheet).toEqual({ width: 297, height: 210 })
  })

  it('keeps the chosen orientation even when it does not match the design', () => {
    const layout = computeSheetLayout({ width: 300, height: 100 }, options({ orientation: 'portrait' }))
    expect(layout.landscape).toBe(false)
    expect(layout.sheet).toEqual({ width: 210, height: 297 })
  })

  it('keeps margins clear of the design', () => {
    const m = MARGIN_MM.normal
    const layout = computeSheetLayout({ width: 100, height: 100 }, options({ margin: 'normal' }))
    expect(layout.clip).toEqual({ x: m, y: m, width: 210 - 2 * m, height: 297 - 2 * m })
    expect(layout.image.x).toBeCloseTo(m)
    expect(layout.image.width).toBeCloseTo(210 - 2 * m)
  })

  it('fills the printable area and crops the overflow', () => {
    const layout = computeSheetLayout({ width: 100, height: 100 }, options({ scale: 'fill' }))
    expect(layout.image.height).toBeCloseTo(297)
    expect(layout.image.x).toBeLessThan(0)
    expect(layout.trim).toEqual({ x: 0, y: 0, width: 210, height: 297 })
  })

  it('prints at actual size, centred', () => {
    const layout = computeSheetLayout({ width: 50, height: 80 }, options({ scale: 'actual' }))
    expect(layout.image).toEqual({ x: 80, y: 108.5, width: 50, height: 80 })
  })

  it('cuts the paper to the design at design size, ignoring margins', () => {
    const layout = computeSheetLayout({ width: 90, height: 54 }, options({ paper: 'design', margin: 'wide' }))
    expect(layout.sheet).toEqual({ width: 90, height: 54 })
    expect(layout.image).toEqual({ x: 0, y: 0, width: 90, height: 54 })
  })

  it('makes room for crop marks', () => {
    const design = computeSheetLayout({ width: 90, height: 54 }, options({ paper: 'design', cropMarks: true }))
    expect(design.sheet).toEqual({ width: 90 + 2 * CROP_MARK_SPACE_MM, height: 54 + 2 * CROP_MARK_SPACE_MM })
    expect(design.image.x).toBe(CROP_MARK_SPACE_MM)

    const a4 = computeSheetLayout({ width: 100, height: 100 }, options({ margin: 'narrow', cropMarks: true }))
    expect(a4.clip.x).toBe(Math.max(MARGIN_MM.narrow, CROP_MARK_SPACE_MM))
  })
})

describe('cropMarkLines', () => {
  it('draws two hairlines per corner, outside the trim box', () => {
    const trim = { x: 10, y: 10, width: 50, height: 30 }
    const lines = cropMarkLines(trim)
    expect(lines).toHaveLength(8)
    for (const line of lines) {
      const inside = line.x > trim.x && line.x + line.width < trim.x + trim.width &&
        line.y > trim.y && line.y + line.height < trim.y + trim.height
      expect(inside).toBe(false)
      expect(line.width === 0 || line.height === 0).toBe(true)
    }
  })
})

describe('renderScale', () => {
  it('renders enough pixels for the printed size at the chosen DPI', () => {
    // 1 inch printed at 300 DPI from a 100 px design → 300 px → 3×
    expect(renderScale({ width: 100, height: 100 }, { width: 25.4, height: 25.4 }, 300)).toBeCloseTo(3)
  })

  it('stays inside the pixel budget', () => {
    const scale = renderScale({ width: 1000, height: 1000 }, { width: 1000, height: 1000 }, 600)
    expect(1000 * scale * 1000 * scale).toBeLessThanOrEqual(MAX_RENDER_PIXELS + 1)
  })
})

describe('nativePageSize', () => {
  it('names standard paper', () => {
    expect(nativePageSize('letter', { width: 279.4, height: 215.9 })).toBe('Letter')
  })

  it('gives design-sized paper in portrait microns', () => {
    expect(nativePageSize('design', { width: 90, height: 54 })).toEqual({ width: 54000, height: 90000 })
  })
})

describe('parsePageRange', () => {
  it('reads single pages and ranges into sorted 0-based indices', () => {
    expect(parsePageRange('3, 1-2', 5)).toEqual([0, 1, 2])
    expect(parsePageRange(' 2 - 4 ,4', 5)).toEqual([1, 2, 3])
  })

  it('rejects malformed or out-of-range input', () => {
    expect(parsePageRange('', 5)).toBeNull()
    expect(parsePageRange('0', 5)).toBeNull()
    expect(parsePageRange('6', 5)).toBeNull()
    expect(parsePageRange('3-1', 5)).toBeNull()
    expect(parsePageRange('1-', 5)).toBeNull()
    expect(parsePageRange('a', 5)).toBeNull()
  })
})
