/** Tick spacings that read cleanly on a ruler: 1, 2, 2.5, 5 × a power of ten. */
const BASES = [1, 2, 2.5, 5]
const TARGET_TICKS = 6
const MIN_TICKS = 4
const MAX_TICKS = 9

/** How many multiples of `step` fall inside [min, max]. */
const tickCount = (min: number, max: number, step: number) => {
  const eps = step * 1e-9
  return Math.floor((max + eps) / step) - Math.ceil((min - eps) / step) + 1
}

/**
 * A tick spacing that puts about six clean, evenly spaced marks on a slider
 * (multiples of the step, so a 50–300 range reads 50, 100 … 300 rather than
 * 62.5, 93.75 …). Returns undefined when no spacing gives a usable scale.
 */
export const niceTickStep = (min: number, max: number): number | undefined => {
  const range = max - min
  if (!(range > 0) || !Number.isFinite(range)) return undefined
  let best: { step: number; count: number } | undefined
  for (let power = Math.floor(Math.log10(range)) - 2; power <= Math.ceil(Math.log10(range)); power++) {
    for (const base of BASES) {
      const step = Math.round(base * 10 ** power * 1e6) / 1e6
      const count = tickCount(min, max, step)
      if (count < MIN_TICKS || count > MAX_TICKS) continue
      const better = !best
        || Math.abs(count - TARGET_TICKS) < Math.abs(best.count - TARGET_TICKS)
        // Equally close: the finer scale.
        || (Math.abs(count - TARGET_TICKS) === Math.abs(best.count - TARGET_TICKS) && count > best.count)
      if (better) best = { step, count }
    }
  }
  return best?.step
}
