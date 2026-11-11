import type { BulletStyle, ListSettings, NumberStyle, ParagraphStyles } from './richTextTypes'

/** Marker styles by nesting level when a list item does not pick one */
const LEVEL_BULLETS: BulletStyle[] = ['•', '◦', '▪']
const LEVEL_NUMBERS: NumberStyle[] = ['decimal', 'lower-alpha', 'lower-roman']

export const BULLET_STYLES: BulletStyle[] = ['•', '◦', '▪', '–', '➤', '✓']
export const NUMBER_STYLES: NumberStyle[] = ['decimal', 'lower-alpha', 'upper-alpha', 'lower-roman', 'upper-roman']

const ROMAN: [number, string][] = [
  [1000, 'm'], [900, 'cm'], [500, 'd'], [400, 'cd'], [100, 'c'], [90, 'xc'],
  [50, 'l'], [40, 'xl'], [10, 'x'], [9, 'ix'], [5, 'v'], [4, 'iv'], [1, 'i'],
]

export const toRoman = (value: number): string => {
  let n = Math.max(1, Math.floor(value))
  let out = ''
  for (const [amount, letters] of ROMAN) {
    while (n >= amount) {
      out += letters
      n -= amount
    }
  }
  return out
}

/** 1 → a, 26 → z, 27 → aa (spreadsheet-style) */
export const toAlpha = (value: number): string => {
  let n = Math.max(1, Math.floor(value))
  let out = ''
  while (n > 0) {
    n--
    out = String.fromCharCode(97 + (n % 26)) + out
    n = Math.floor(n / 26)
  }
  return out
}

export const formatNumber = (value: number, style: NumberStyle): string => {
  switch (style) {
    case 'lower-alpha': return toAlpha(value)
    case 'upper-alpha': return toAlpha(value).toUpperCase()
    case 'lower-roman': return toRoman(value)
    case 'upper-roman': return toRoman(value).toUpperCase()
    default: return String(value)
  }
}

export const resolveListStyle = (list: ListSettings): BulletStyle | NumberStyle => {
  if (list.style) return list.style
  const pool = list.type === 'bullet' ? LEVEL_BULLETS : LEVEL_NUMBERS
  return pool[list.level % pool.length]
}

/**
 * Marker text for every list paragraph, by paragraph index. Numbering counts
 * consecutive items per level: a deeper level restarts when a shallower item
 * appears, and any non-list paragraph ends the list.
 */
export function computeListMarkers(paragraphStyles: ParagraphStyles, paragraphCount: number): Map<number, string> {
  const markers = new Map<number, string>()
  let counters: number[] = []
  let kinds: string[] = []
  for (let p = 0; p < paragraphCount; p++) {
    const list = paragraphStyles[p]?.list
    if (!list) {
      counters = []
      kinds = []
      continue
    }
    const level = Math.max(0, list.level)
    const style = resolveListStyle(list)
    const kind = `${list.type}:${style}`
    // Deeper levels start over under a new parent item
    counters.length = level + 1
    kinds.length = level + 1
    if (kinds[level] !== kind) counters[level] = 0
    kinds[level] = kind
    counters[level] = (counters[level] ?? 0) + 1
    markers.set(p, list.type === 'bullet' ? style : `${formatNumber(counters[level], style as NumberStyle)}.`)
  }
  return markers
}
