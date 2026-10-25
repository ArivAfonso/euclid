import type { NumberFormat } from './types'

export const DEFAULT_NUMBER_FORMAT: NumberFormat = {
  prefix: '',
  suffix: '',
  decimals: -1,
  thousands: true,
  compact: false,
}

const COMPACT_UNITS: [number, string][] = [
  [1e12, 'T'],
  [1e9, 'B'],
  [1e6, 'M'],
  [1e3, 'K'],
]

/** Up to `max` decimals, trailing zeros dropped. */
const autoDecimals = (value: number, max = 2): number => {
  if (Number.isInteger(value)) return 0
  const abs = Math.abs(value)
  // Small magnitudes need more places to say anything.
  const needed = abs > 0 && abs < 1 ? Math.min(6, Math.ceil(-Math.log10(abs)) + 1) : max
  const fixed = value.toFixed(Math.max(needed, max))
  const trimmed = fixed.replace(/\.?0+$/, '')
  const dot = trimmed.indexOf('.')
  return dot === -1 ? 0 : trimmed.length - dot - 1
}

const groupThousands = (digits: string): string => digits.replace(/\B(?=(\d{3})+(?!\d))/g, ',')

const toDigits = (abs: number, decimals: number, thousands: boolean): string => {
  const fixed = abs.toFixed(decimals)
  if (!thousands) return fixed
  const [int, frac] = fixed.split('.')
  return frac !== undefined ? `${groupThousands(int)}.${frac}` : groupThousands(int)
}

export interface FormatOverrides {
  /** Force compact notation (axis ticks). */
  compact?: boolean
  /** Ignore prefix/suffix (e.g. percentages). */
  bare?: boolean
  /** Extra suffix after the formatted number. */
  append?: string
  /** Decimal places when the format says "auto". */
  decimals?: number
}

export const formatNumber = (value: number, format: Partial<NumberFormat> = {}, overrides: FormatOverrides = {}): string => {
  if (!Number.isFinite(value)) return ''
  const f = { ...DEFAULT_NUMBER_FORMAT, ...format }
  const compact = overrides.compact ?? f.compact
  const sign = value < 0 ? '-' : ''
  let abs = Math.abs(value)
  let unit = ''
  if (compact) {
    const found = COMPACT_UNITS.find(([size]) => abs >= size)
    if (found) {
      abs /= found[0]
      unit = found[1]
    }
  }
  const decimals = f.decimals >= 0
    ? f.decimals
    : overrides.decimals ?? (unit ? Math.min(1, autoDecimals(abs, 1)) : autoDecimals(abs))
  // Rounding can carry into the next unit (999.96K → 1000.0K).
  if (unit && Number(abs.toFixed(decimals)) >= 1000) {
    const index = COMPACT_UNITS.findIndex(([, u]) => u === unit)
    if (index > 0) {
      abs = abs / 1000
      unit = COMPACT_UNITS[index - 1][1]
    }
  }
  const body = toDigits(abs, decimals, f.thousands) + unit
  const prefix = overrides.bare ? '' : f.prefix
  const suffix = overrides.bare ? '' : f.suffix
  return `${sign}${prefix}${body}${suffix}${overrides.append ?? ''}`
}

export const formatPercent = (fraction: number, decimals = -1): string => {
  const pct = fraction * 100
  const places = decimals >= 0 ? decimals : Math.abs(pct) < 10 && !Number.isInteger(pct) ? 1 : 0
  return `${pct.toFixed(places)}%`
}

/** Decimal places needed to write `n` (0.25 → 2, 5 → 0). */
export const decimalsOf = (n: number): number => {
  if (!Number.isFinite(n)) return 0
  const s = Number(n.toPrecision(12)).toString()
  if (s.includes('e-')) return Math.min(12, Number(s.split('e-')[1]))
  const dot = s.indexOf('.')
  return dot === -1 ? 0 : s.length - dot - 1
}

/** Tick labels: compact once the axis reaches five digits. */
export const formatTick = (value: number, format: Partial<NumberFormat>, axisMax: number, step: number): string => {
  const compact = format.compact || Math.abs(axisMax) >= 10000
  // Ticks follow the step's precision, not the data labels' fixed decimals.
  return formatNumber(value, { ...format, decimals: -1 }, { compact, decimals: compact ? undefined : Math.min(6, decimalsOf(step)) })
}
