/**
 * Fabric saves character styles as ranges, merging neighbours whose styles
 * look the same, but it only compares the keys it renders (fill, font, …).
 * Neighbours that differ only in a link or a field would be merged and lose
 * where the link or field ends, so rich text compares every key instead.
 *
 * The output matches fabric's `stylesToArray` format, so fabric's own
 * `stylesFromArray` loads it: indices count graphemes and skip the newlines.
 */

type CharStyle = Record<string, unknown>
type LineStyles = Record<number, Record<number, CharStyle>>

export interface StyleRange {
  start: number
  end: number
  style: CharStyle
}

const sameStyle = (a: CharStyle, b: CharStyle) => {
  const keys = Object.keys(a)
  if (keys.length !== Object.keys(b).length) return false
  return keys.every((key) => a[key] === b[key])
}

export function stylesToRanges(
  styles: LineStyles,
  text: string,
  // Pass fabric's util.graphemeSplit so indices match how fabric loads them
  splitGraphemes: (text: string) => string[] = (value) => Array.from(value),
): StyleRange[] {
  const ranges: StyleRange[] = []
  const lines = text.split('\n')
  let charIndex = -1
  for (let i = 0; i < lines.length; i++) {
    const chars = splitGraphemes(lines[i])
    const lineStyles = styles[i]
    if (!lineStyles) {
      charIndex += chars.length
      continue
    }
    let previous: CharStyle | undefined
    for (let c = 0; c < chars.length; c++) {
      charIndex++
      const style = lineStyles[c]
      if (style && Object.keys(style).length) {
        const last = ranges[ranges.length - 1]
        if (previous && last && last.end === charIndex && sameStyle(previous, style)) last.end++
        else ranges.push({ start: charIndex, end: charIndex + 1, style: { ...style } })
      }
      previous = style
    }
  }
  return ranges
}
