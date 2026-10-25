import { describe, expect, it } from 'vitest'
import { niceTickStep } from '@/utils/sliderTicks'

/** The marks a slider would draw for this range. */
const marks = (min: number, max: number) => {
  const step = niceTickStep(min, max)!
  const out: number[] = []
  for (let v = Math.ceil(min / step) * step; v <= max + step * 1e-9; v += step) out.push(Math.round(v * 1e6) / 1e6)
  return out
}

describe('niceTickStep', () => {
  it.each([
    // [min, max, expected marks] — ranges the chart and formula sliders use
    [0, 100, [0, 20, 40, 60, 80, 100]],
    [50, 300, [50, 100, 150, 200, 250, 300]],
    [0, 80, [0, 20, 40, 60, 80]],
    [0, 120, [0, 20, 40, 60, 80, 100, 120]],
    [10, 100, [20, 40, 60, 80, 100]],
    [-180, 180, [-150, -100, -50, 0, 50, 100, 150]],
    [2, 12, [2, 4, 6, 8, 10, 12]],
  ])('%s–%s', (min, max, expected) => {
    expect(marks(min as number, max as number)).toEqual(expected)
  })

  it('has no step for an empty or invalid range', () => {
    expect(niceTickStep(5, 5)).toBeUndefined()
    expect(niceTickStep(10, 0)).toBeUndefined()
    expect(niceTickStep(0, Infinity)).toBeUndefined()
  })

  it('keeps every slider between 4 and 9 marks', () => {
    for (const [min, max] of [[0, 1], [0, 30], [1, 60], [4, 1000], [0, 360], [-90, 90], [5, 200]]) {
      const n = marks(min, max).length
      expect(n).toBeGreaterThanOrEqual(4)
      expect(n).toBeLessThanOrEqual(9)
    }
  })
})
