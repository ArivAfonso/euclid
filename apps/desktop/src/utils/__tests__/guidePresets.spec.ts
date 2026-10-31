import { describe, expect, it } from 'vitest'
import {
  DIVIDE_PRESETS, divideGuides, goldenGuides, gridGuides, marginGuides, outlineGuides, safeAreaGuides, withoutDuplicates,
  type GuideAxis, type GuideSpec,
} from '../guidePresets'

const bounds = { left: 100, top: 50, width: 600, height: 300 }

const positions = (guides: GuideSpec[], axis: GuideAxis) =>
  guides.filter((guide) => guide.axis === axis).map((guide) => guide.position)

describe('guide presets', () => {
  it('divides both axes into equal parts', () => {
    const guides = divideGuides(bounds, 3)
    expect(positions(guides, 'vertical')).toEqual([300, 500])
    expect(positions(guides, 'horizontal')).toEqual([150, 250])
  })

  it('places a single centre line for two parts and nothing for one', () => {
    expect(divideGuides(bounds, 2)).toEqual([
      { axis: 'vertical', position: 400 },
      { axis: 'horizontal', position: 200 },
    ])
    expect(divideGuides(bounds, 1)).toEqual([])
  })

  it('splits at the golden ratio', () => {
    const [first, second] = positions(goldenGuides(bounds), 'vertical')
    expect((first - bounds.left) / bounds.width).toBeCloseTo(0.382, 3)
    expect((second - bounds.left) / bounds.width).toBeCloseTo(0.618, 3)
  })

  it('insets margins from each edge and skips axes that are too small', () => {
    expect(marginGuides(bounds, 20)).toEqual([
      { axis: 'vertical', position: 120 },
      { axis: 'vertical', position: 680 },
      { axis: 'horizontal', position: 70 },
      { axis: 'horizontal', position: 330 },
    ])
    // 150px insets meet in the middle of the 300px height
    expect(positions(marginGuides(bounds, 150), 'horizontal')).toEqual([])
    expect(positions(marginGuides(bounds, 150), 'vertical')).toEqual([250, 550])
  })

  it('sizes the safe area from each axis', () => {
    const guides = safeAreaGuides(bounds, 10)
    expect(positions(guides, 'vertical')).toEqual([160, 640])
    expect(positions(guides, 'horizontal')).toEqual([80, 320])
  })

  it('builds columns with gutters inside the margins', () => {
    const guides = gridGuides(bounds, { columns: 3, rows: 1, gutter: 20, margin: 40 })
    // Inner width 520, three 160px columns separated by 20px gutters
    expect(positions(guides, 'vertical')).toEqual([140, 660, 300, 320, 480, 500])
    // One row: only the margin guides
    expect(positions(guides, 'horizontal')).toEqual([90, 310])
  })

  it('uses one guide per division when there is no gutter or margin', () => {
    const guides = gridGuides(bounds, { columns: 2, rows: 3, gutter: 0, margin: 0 })
    expect(positions(guides, 'vertical')).toEqual([400])
    expect(positions(guides, 'horizontal')).toEqual([150, 250])
  })

  it('drops divisions that do not fit', () => {
    const guides = gridGuides(bounds, { columns: 40, rows: 1, gutter: 20, margin: 0 })
    expect(guides).toEqual([])
  })

  it('outlines the edges, optionally with centre lines', () => {
    expect(positions(outlineGuides(bounds, false), 'vertical')).toEqual([100, 700])
    expect(positions(outlineGuides(bounds, true), 'horizontal')).toEqual([50, 200, 350])
  })

  it('skips guides that already exist or repeat', () => {
    const existing: GuideSpec[] = [{ axis: 'vertical', position: 300.2 }]
    const guides: GuideSpec[] = [
      { axis: 'vertical', position: 300 },
      { axis: 'horizontal', position: 300 },
      { axis: 'horizontal', position: 300.4 },
      { axis: 'vertical', position: 500 },
    ]
    expect(withoutDuplicates(guides, existing)).toEqual([
      { axis: 'horizontal', position: 300 },
      { axis: 'vertical', position: 500 },
    ])
  })

  it('gives every divide preset some guides', () => {
    DIVIDE_PRESETS.forEach((preset) => expect(preset.build(bounds).length).toBeGreaterThan(0))
  })
})
