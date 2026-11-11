import type { ParagraphStyle, ParagraphStyles } from './richTextTypes'

/**
 * Moves paragraph styles when lines are inserted or removed, mirroring
 * fabric's `shiftLineStyles(lineIndex, offset)`:
 * - offset > 0: `offset` new paragraphs follow `lineIndex` and inherit its
 *   style (Enter in a list item starts another item);
 * - offset < 0: paragraphs `lineIndex + offset + 1 … lineIndex` were merged
 *   into `lineIndex + offset`, which keeps its own style.
 */
export function shiftParagraphStyles(styles: ParagraphStyles, lineIndex: number, offset: number): ParagraphStyles {
  if (!offset) return styles
  const next: ParagraphStyles = {}
  for (const [key, style] of Object.entries(styles)) {
    const p = Number(key)
    if (p <= lineIndex + Math.min(0, offset)) next[p] = style
    else if (p > lineIndex) next[p + offset] = style
  }
  const inherited = styles[lineIndex]
  if (offset > 0 && inherited) {
    for (let k = 1; k <= offset; k++) next[lineIndex + k] = { ...inherited }
  }
  return next
}

/** Merges a change into the given paragraphs; `undefined` values remove a setting */
export function patchParagraphStyles(styles: ParagraphStyles, paragraphs: number[], patch: Partial<ParagraphStyle>): ParagraphStyles {
  const next: ParagraphStyles = { ...styles }
  for (const p of paragraphs) {
    const merged: Record<string, unknown> = { ...(next[p] ?? {}), ...patch }
    for (const key of Object.keys(merged)) if (merged[key] === undefined) delete merged[key]
    if (Object.keys(merged).length) next[p] = merged as ParagraphStyle
    else delete next[p]
  }
  return next
}

/** Drops styles for paragraphs that no longer exist */
export function pruneParagraphStyles(styles: ParagraphStyles, paragraphCount: number): ParagraphStyles {
  const keys = Object.keys(styles).map(Number)
  if (keys.every((p) => p < paragraphCount)) return styles
  const next: ParagraphStyles = {}
  for (const p of keys) if (p < paragraphCount) next[p] = styles[p]
  return next
}

export function cloneParagraphStyles(styles: ParagraphStyles | undefined): ParagraphStyles {
  const next: ParagraphStyles = {}
  for (const [key, style] of Object.entries(styles ?? {})) {
    next[Number(key)] = { ...style, ...(style.list ? { list: { ...style.list } } : {}) }
  }
  return next
}
