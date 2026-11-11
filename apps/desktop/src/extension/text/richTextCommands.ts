/**
 * Formatting operations on the editor's Textbox, shared by the floating text
 * toolbar, the properties panel and keyboard shortcuts. No Vue here.
 *
 * Scope follows word processors: a selection is formatted as selected; a bare
 * caret inside a word formats the word; a bare caret elsewhere formats what is
 * typed next; and when the box isn't being edited, the whole text.
 */
import { nanoid } from 'nanoid'
import { util } from 'fabric'
import type { Textbox } from '@/extension/object/Textbox'
import { resolveListStyle } from './listMarkers'
import { patchParagraphStyles } from './paragraphStyles'
import { formatFieldValue, type FieldContext } from './textFields'
import {
  CONTENT_STYLE_KEYS, LINK_COLOR, LIST_INDENT_EM, MAX_LIST_LEVEL,
  type BulletStyle, type DateFieldFormat, type FieldType, type ListType, type NumberStyle,
  type ParagraphAlign, type ParagraphStyle, type ParagraphStyles,
} from './richTextTypes'

type CharStyle = Record<string, any>

/** Properties that also exist on the box itself */
const BOX_STYLE_KEYS = ['fontFamily', 'fontSize', 'fontWeight', 'fontStyle', 'underline', 'overline', 'linethrough', 'fill', 'textBackgroundColor'] as const

export interface TextRange {
  start: number
  end: number
  /** Not editing: the command covers the whole text */
  whole: boolean
}

// ─── Walking characters ──────────────────────────────────────

/** Calls fn for every character (not newline) from start to end, by selection index */
function walkChars(tb: Textbox, start: number, end: number, fn: (line: number, char: number, index: number) => void) {
  const lines = tb._unwrappedTextLines
  let { lineIndex: line, charIndex: char } = tb.get2DCursorLocation(start, true)
  for (let i = start; i < end && line < lines.length; i++) {
    if (char >= lines[line].length) {
      // This index is the newline
      line++
      char = 0
      continue
    }
    fn(line, char, i)
    char++
  }
}

const styleAt = (tb: Textbox, line: number, char: number): CharStyle | undefined => (tb.styles[line] as any)?.[char]

const ensureStyle = (tb: Textbox, line: number, char: number): CharStyle => {
  if (!tb.styles[line]) tb.styles[line] = {}
  const lineStyles = tb.styles[line] as any
  return (lineStyles[char] ??= {})
}

const boxStyle = (tb: Textbox): CharStyle => Object.fromEntries([...BOX_STYLE_KEYS, 'deltaY'].map((key) => [key, (tb as any)[key]]))

/** Complete styles (box values overlaid with character values) of the characters in a range */
export function charStylesIn(tb: Textbox, start: number, end: number): CharStyle[] {
  const base = boxStyle(tb)
  const styles: CharStyle[] = []
  walkChars(tb, start, end, (line, char) => styles.push({ ...base, ...(styleAt(tb, line, char) ?? {}) }))
  return styles
}

const isWordChar = (grapheme: string | undefined) => !!grapheme && /[\p{L}\p{N}_'’-]/u.test(grapheme)

/** The word a bare caret is inside, if any */
function wordAt(tb: Textbox, index: number): { start: number; end: number } | null {
  const text = tb._text
  let start = index
  let end = index
  while (start > 0 && isWordChar(text[start - 1])) start--
  while (end < text.length && isWordChar(text[end])) end++
  return start < index && index < end ? { start, end } : null
}

/** What a formatting command covers; null means a bare caret outside a word (format what is typed next) */
export function formattingRange(tb: Textbox): TextRange | null {
  if (!tb.isEditing) return { start: 0, end: tb._text.length, whole: true }
  const start = Math.min(tb.selectionStart, tb.selectionEnd)
  const end = Math.max(tb.selectionStart, tb.selectionEnd)
  if (start !== end) return { start, end, whole: false }
  const word = wordAt(tb, start)
  return word ? { ...word, whole: false } : null
}

/** Style typing would produce at the caret: the character before it, plus pending formatting */
function caretStyle(tb: Textbox): CharStyle {
  const index = tb.selectionStart
  const neighbour = index > 0 && tb._text[index - 1] !== '\n' ? index - 1 : index
  const styles = charStylesIn(tb, neighbour, neighbour + 1)
  return { ...(styles[0] ?? boxStyle(tb)), ...(tb._pendingStyle ?? {}) }
}

/** Keeps the hidden textarea, caret and caches in step after the text changed under it */
function syncEditing(tb: Textbox) {
  if (!tb.isEditing || !tb.hiddenTextarea) return
  tb.hiddenTextarea.value = tb.text
  tb.selectionStart = Math.min(tb.selectionStart, tb._text.length)
  tb.selectionEnd = Math.min(tb.selectionEnd, tb._text.length)
  tb._updateTextarea()
}

function relayout(tb: Textbox) {
  tb.set('dirty', true)
  tb.initDimensions()
  tb.setCoords()
  tb.canvas?.requestRenderAll()
}

// ─── Character formatting ────────────────────────────────────

export interface FormattingState {
  editing: boolean
  bold: boolean
  italic: boolean
  underline: boolean
  strikethrough: boolean
  overline: boolean
  script: 'super' | 'sub' | null
  /** null when the characters differ */
  fontFamily: string | null
  fontSize: number | null
  fontWeight: string | null
  fill: string | null
  highlight: string | null
  link: string | null
  align: ParagraphAlign | null
  list: { type: ListType; style: BulletStyle | NumberStyle } | null
  paragraph: ParagraphStyle
}

export const isBoldWeight = (weight: unknown) => weight === 'bold' || Number(weight) >= 600

const common = <T>(values: T[]): T | null => (values.length && values.every((v) => v === values[0]) ? values[0] : null)

/** fabric's justify-left / -center / -right read as justify */
export const normalizeAlign = (align: string): ParagraphAlign =>
  align.startsWith('justify') ? 'justify' : (['left', 'center', 'right'].includes(align) ? align as ParagraphAlign : 'left')

export function readFormattingState(tb: Textbox): FormattingState {
  const range = formattingRange(tb)
  let styles = range ? charStylesIn(tb, range.start, range.end) : [caretStyle(tb)]
  if (!styles.length) styles = [caretStyle(tb)]
  const every = (test: (style: CharStyle) => boolean) => styles.every(test)

  const paragraphs = tb.selectedParagraphs()
  const paragraphStyles = paragraphs.map((p) => tb._paragraph(p))
  const align = common(paragraphStyles.map((style) => style.align ?? normalizeAlign(tb.textAlign)))
  const lists = paragraphStyles.map((style) => style.list)
  const firstList = lists[0]
  const sameList = firstList && lists.every((list) => list?.type === firstList.type && resolveListStyle(list) === resolveListStyle(firstList))

  return {
    editing: !!tb.isEditing,
    bold: every((s) => isBoldWeight(s.fontWeight)),
    italic: every((s) => s.fontStyle === 'italic'),
    underline: every((s) => !!s.underline),
    strikethrough: every((s) => !!s.linethrough),
    overline: every((s) => !!s.overline),
    script: every((s) => (s.deltaY ?? 0) < 0) ? 'super' : every((s) => (s.deltaY ?? 0) > 0) ? 'sub' : null,
    fontFamily: common(styles.map((s) => s.fontFamily)),
    fontSize: common(styles.map((s) => Number(s.scriptBase ?? s.fontSize))),
    fontWeight: common(styles.map((s) => String(s.fontWeight === 'normal' ? '400' : s.fontWeight === 'bold' ? '700' : s.fontWeight ?? '400'))),
    fill: common(styles.map((s) => (typeof s.fill === 'string' ? s.fill : null))),
    highlight: common(styles.map((s) => s.textBackgroundColor || null)),
    link: currentLink(tb),
    align,
    list: sameList ? { type: firstList.type, style: resolveListStyle(firstList) } : null,
    paragraph: paragraphStyles[0] ?? {},
  }
}

/** Sets (or, for undefined values, removes) character style keys on a range */
export function setRangeStyle(tb: Textbox, start: number, end: number, patch: CharStyle) {
  walkChars(tb, start, end, (line, char) => {
    const style = ensureStyle(tb, line, char)
    for (const [key, value] of Object.entries(patch)) {
      if (value === undefined) delete style[key]
      else style[key] = value
    }
  })
  ;(tb as any)._forceClearCache = true
}

/**
 * Applies character formatting with word-processor scope. Returns where it
 * went: 'pending' means it will apply to the next typed characters.
 */
export function applyCharStyle(tb: Textbox, patch: CharStyle): 'range' | 'whole' | 'pending' {
  const range = formattingRange(tb)
  if (!range) {
    tb._pendingStyle = { ...(tb._pendingStyle ?? {}), ...patch }
    tb.canvas?.requestRenderAll()
    return 'pending'
  }
  if (range.whole) {
    // Box-level values for keys the box has; the characters' own overrides of them go
    const boxPatch: CharStyle = {}
    const charPatch: CharStyle = {}
    for (const [key, value] of Object.entries(patch)) {
      if ((BOX_STYLE_KEYS as readonly string[]).includes(key) && value !== undefined) boxPatch[key] = value
      else charPatch[key] = value
    }
    if (Object.keys(boxPatch).length) {
      tb.set(boxPatch)
      setRangeStyle(tb, range.start, range.end, Object.fromEntries(Object.keys(boxPatch).map((key) => [key, undefined])))
    }
    if (Object.keys(charPatch).length) setRangeStyle(tb, range.start, range.end, charPatch)
  } else {
    setRangeStyle(tb, range.start, range.end, patch)
  }
  relayout(tb)
  return range.whole ? 'whole' : 'range'
}

/** Turns a boolean style on for the range, or off if all of it already has it */
export function toggleCharStyle(tb: Textbox, key: 'underline' | 'linethrough' | 'overline') {
  const state = readFormattingState(tb)
  const on = key === 'underline' ? state.underline : key === 'linethrough' ? state.strikethrough : state.overline
  applyCharStyle(tb, { [key]: !on })
}

export function toggleScript(tb: Textbox, kind: 'super' | 'sub') {
  const schema = kind === 'super' ? tb.superscript : tb.subscript
  const state = readFormattingState(tb)
  const turningOff = state.script === kind
  const range = formattingRange(tb)
  if (!range) {
    const caret = caretStyle(tb)
    const base = Number(caret.scriptBase ?? caret.fontSize ?? tb.fontSize)
    tb._pendingStyle = turningOff
      ? { ...(tb._pendingStyle ?? {}), fontSize: base, deltaY: 0, scriptBase: undefined }
      : { ...(tb._pendingStyle ?? {}), fontSize: base * schema.size, deltaY: base * schema.baseline, scriptBase: base }
    return
  }
  walkChars(tb, range.start, range.end, (line, char) => {
    const style = ensureStyle(tb, line, char)
    const base = Number(style.scriptBase ?? style.fontSize ?? tb.fontSize)
    if (turningOff) {
      if (base === tb.fontSize) delete style.fontSize
      else style.fontSize = base
      delete style.deltaY
      delete style.scriptBase
    } else {
      style.fontSize = base * schema.size
      style.deltaY = base * schema.baseline
      style.scriptBase = base
    }
  })
  relayout(tb)
}

export type TextCase = 'upper' | 'lower' | 'title' | 'sentence'

/** Changes letter case, keeping every character's formatting */
export function changeCase(tb: Textbox, mode: TextCase) {
  const range = formattingRange(tb)
  if (!range) return
  const chars = tb._text.slice(range.start, range.end)
  let atWordStart = range.start === 0 || !isWordChar(tb._text[range.start - 1])
  let atSentenceStart = range.start === 0 || /[.!?]\s*$/.test(tb._text.slice(Math.max(0, range.start - 3), range.start).join(''))
  const next = chars.map((c) => {
    let out = c
    if (mode === 'upper') out = c.toUpperCase()
    else if (mode === 'lower') out = c.toLowerCase()
    else if (mode === 'title') out = atWordStart ? c.toUpperCase() : c.toLowerCase()
    else out = atSentenceStart && isWordChar(c) ? c.toUpperCase() : c.toLowerCase()
    if (isWordChar(c)) {
      atWordStart = false
      atSentenceStart = false
    } else {
      atWordStart = true
      if (/[.!?\n]/.test(c)) atSentenceStart = true
    }
    // Keep characters whose case form is longer (ß → SS) so styles stay aligned
    return util.string.graphemeSplit(out).length === 1 ? out : c
  })
  if (next.join('') === chars.join('')) return
  const text = [...tb._text]
  text.splice(range.start, chars.length, ...next)
  tb.set('text', text.join(''))
  syncEditing(tb)
  relayout(tb)
}

/** Removes character formatting (keeping links and fields) and paragraph layout (keeping lists) */
export function clearFormatting(tb: Textbox) {
  const range = formattingRange(tb)
  if (!range) {
    tb._pendingStyle = undefined
    return
  }
  walkChars(tb, range.start, range.end, (line, char) => {
    const style = styleAt(tb, line, char)
    if (!style) return
    const linked = !!style.link
    for (const key of Object.keys(style)) {
      if ((CONTENT_STYLE_KEYS as readonly string[]).includes(key)) continue
      // A link keeps looking like one
      if (linked && ((key === 'underline' && style.underline === true) || (key === 'fill' && style.fill === LINK_COLOR))) continue
      delete style[key]
    }
  })
  if (range.whole) {
    tb.set({ underline: false, linethrough: false, overline: false, fontStyle: 'normal', fontWeight: 'normal', textBackgroundColor: '' })
  }
  const paragraphs = tb.selectedParagraphs()
  const next: ParagraphStyles = { ...tb.paragraphStyles }
  for (const p of paragraphs) {
    const list = tb._paragraph(p).list
    if (list) next[p] = { list }
    else delete next[p]
  }
  tb.set('paragraphStyles', next)
  relayout(tb)
}

// ─── Paragraphs ──────────────────────────────────────────────

export function setAlignment(tb: Textbox, align: ParagraphAlign) {
  if (!tb.isEditing) {
    // The whole box: its own alignment, without per-paragraph overrides
    tb.set({ textAlign: align, paragraphStyles: patchParagraphStyles(tb.paragraphStyles ?? {}, tb.selectedParagraphs(), { align: undefined }) })
    relayout(tb)
    return
  }
  tb.setParagraphStyles(tb.selectedParagraphs(), { align })
}

/** Bullets or numbering on the selected paragraphs; off again if they all have that list already */
export function toggleList(tb: Textbox, type: ListType, style?: BulletStyle | NumberStyle) {
  const paragraphs = tb.selectedParagraphs()
  const allMatch = paragraphs.every((p) => {
    const list = tb._paragraph(p).list
    return list?.type === type && (!style || resolveListStyle(list) === style)
  })
  const next: ParagraphStyles = { ...tb.paragraphStyles }
  for (const p of paragraphs) {
    const current = tb._paragraph(p)
    if (allMatch && !style) {
      const { list: _removed, ...rest } = current
      if (Object.keys(rest).length) next[p] = rest
      else delete next[p]
    } else {
      // A list lays out its own indent
      const { indent: _indent, firstLine: _firstLine, ...rest } = current
      next[p] = { ...rest, list: { type, level: current.list?.level ?? 0, ...(style ? { style } : {}) } }
    }
  }
  tb.set('paragraphStyles', next)
  if (tb.isEditing) tb._updateTextarea()
  relayout(tb)
}

/** Indent one step in or out; list items change level instead */
export function changeIndent(tb: Textbox, direction: 1 | -1) {
  const step = tb.fontSize * LIST_INDENT_EM
  const next: ParagraphStyles = { ...tb.paragraphStyles }
  for (const p of tb.selectedParagraphs()) {
    const current = tb._paragraph(p)
    if (current.list) {
      next[p] = { ...current, list: { ...current.list, level: Math.max(0, Math.min(MAX_LIST_LEVEL, current.list.level + direction)) } }
      continue
    }
    const indent = Math.max(0, (current.indent ?? 0) + direction * step)
    const { indent: _old, ...rest } = current
    if (indent > 0) next[p] = { ...rest, indent }
    else if (Object.keys(rest).length) next[p] = rest
    else delete next[p]
  }
  tb.set('paragraphStyles', next)
  if (tb.isEditing) tb._updateTextarea()
  relayout(tb)
}

export function setParagraphFormat(tb: Textbox, patch: Partial<ParagraphStyle>) {
  tb.setParagraphStyles(tb.selectedParagraphs(), patch)
  relayout(tb)
}

// ─── Links ───────────────────────────────────────────────────

/** The run of characters sharing a link around a caret index */
export function linkRunAt(tb: Textbox, index: number): { start: number; end: number; url: string } | null {
  const at = tb.charStyleAt(index)?.link ? index : tb.charStyleAt(index - 1)?.link ? index - 1 : -1
  if (at < 0) return null
  const url = tb.charStyleAt(at)!.link as string
  let start = at
  let end = at + 1
  while (start > 0 && tb._text[start - 1] !== '\n' && tb.charStyleAt(start - 1)?.link === url) start--
  while (end < tb._text.length && tb._text[end] !== '\n' && tb.charStyleAt(end)?.link === url) end++
  return { start, end, url }
}

export function currentLink(tb: Textbox): string | null {
  if (!tb.isEditing) {
    const links = new Set<string>()
    walkChars(tb, 0, tb._text.length, (line, char) => {
      const link = styleAt(tb, line, char)?.link
      if (link) links.add(link)
    })
    return links.size === 1 ? [...links][0] : null
  }
  if (tb.selectionStart === tb.selectionEnd) return linkRunAt(tb, tb.selectionStart)?.url ?? null
  const links = charStylesIn(tb, Math.min(tb.selectionStart, tb.selectionEnd), Math.max(tb.selectionStart, tb.selectionEnd)).map((s) => s.link ?? null)
  return common(links)
}

const LINK_LOOK = { underline: true, fill: LINK_COLOR }

/** Links the selection (or the link / word at the caret); with a bare caret elsewhere, inserts the address as linked text */
export function applyLink(tb: Textbox, url: string) {
  if (tb.isEditing && tb.selectionStart === tb.selectionEnd) {
    const run = linkRunAt(tb, tb.selectionStart) ?? wordAt(tb, tb.selectionStart)
    if (run) {
      setRangeStyle(tb, run.start, run.end, { link: url, ...LINK_LOOK })
    } else {
      const start = tb.selectionStart
      const label = url.replace(/^mailto:/, '')
      const base = { ...(tb.charStyleAt(start - 1) ?? {}), link: url, ...LINK_LOOK }
      const graphemes = util.string.graphemeSplit(label)
      tb.insertChars(label, graphemes.map(() => ({ ...base })) as any[], start)
      tb.selectionStart = tb.selectionEnd = start + graphemes.length
      syncEditing(tb)
    }
  } else {
    const range = formattingRange(tb)!
    setRangeStyle(tb, range.start, range.end, { link: url, ...LINK_LOOK })
  }
  relayout(tb)
}

export function removeLink(tb: Textbox) {
  let start = 0
  let end = tb._text.length
  if (tb.isEditing) {
    if (tb.selectionStart === tb.selectionEnd) {
      const run = linkRunAt(tb, tb.selectionStart)
      if (!run) return
      ;({ start, end } = run)
    } else {
      start = Math.min(tb.selectionStart, tb.selectionEnd)
      end = Math.max(tb.selectionStart, tb.selectionEnd)
    }
  }
  walkChars(tb, start, end, (line, char) => {
    const style = styleAt(tb, line, char)
    if (!style?.link) return
    delete style.link
    if (style.underline === true) delete style.underline
    if (style.fill === LINK_COLOR) delete style.fill
  })
  relayout(tb)
}

// ─── Fields ──────────────────────────────────────────────────

/** Inserts a field at the caret (at the end when the box isn't being edited) */
export function insertField(tb: Textbox, type: FieldType, context: FieldContext, format?: DateFieldFormat) {
  if (!tb.isEditing) {
    tb.enterEditing()
    tb.selectionStart = tb.selectionEnd = tb._text.length
  }
  const start = Math.min(tb.selectionStart, tb.selectionEnd)
  const end = Math.max(tb.selectionStart, tb.selectionEnd)
  const value = formatFieldValue(type, context, format)
  const { link: _link, ...inherited } = tb.charStyleAt(start - 1) ?? {}
  const style = { ...inherited, field: type, fieldId: nanoid(8), ...(format ? { fieldFormat: format } : {}) }
  const graphemes = util.string.graphemeSplit(value)
  tb._keepInsertedStyles = true
  try {
    tb.insertChars(value, graphemes.map(() => ({ ...style })) as any[], start, end)
  } finally {
    tb._keepInsertedStyles = false
  }
  tb.selectionStart = tb.selectionEnd = start + graphemes.length
  syncEditing(tb)
  relayout(tb)
}

/** Brings every field's text up to date. Returns whether anything changed */
export function refreshFields(tb: Textbox, context: FieldContext): boolean {
  if (!tb._hasCharStyleKey('fieldId')) return false
  type Run = { id: string; type: FieldType; format?: DateFieldFormat; start: number; end: number; style: CharStyle }
  const runs: Run[] = []
  walkChars(tb, 0, tb._text.length, (line, char, index) => {
    const style = styleAt(tb, line, char)
    if (!style?.fieldId) return
    const last = runs[runs.length - 1]
    if (last && last.id === style.fieldId && last.end === index) last.end++
    else runs.push({ id: style.fieldId, type: style.field, format: style.fieldFormat, start: index, end: index + 1, style: { ...style } })
  })

  // A field copied with copy/paste shares its id: later copies become plain text
  const seen = new Set<string>()
  const live: Run[] = []
  for (const run of runs) {
    if (seen.has(run.id) || !run.type) {
      walkChars(tb, run.start, run.end, (line, char) => {
        const style = styleAt(tb, line, char)
        if (style) {
          delete style.field
          delete style.fieldId
          delete style.fieldFormat
        }
      })
      continue
    }
    seen.add(run.id)
    live.push(run)
  }

  let changed = false
  // Last first, so earlier indices stay valid
  for (const run of live.reverse()) {
    const value = formatFieldValue(run.type, context, run.format)
    if (value === tb._text.slice(run.start, run.end).join('')) continue
    const graphemes = util.string.graphemeSplit(value)
    tb._keepInsertedStyles = true
    try {
      tb.insertChars(value, graphemes.map(() => ({ ...run.style })) as any[], run.start, run.end)
    } finally {
      tb._keepInsertedStyles = false
    }
    changed = true
  }
  if (changed) {
    syncEditing(tb)
    relayout(tb)
  }
  return changed
}

export const hasFields = (tb: Textbox) => tb._hasCharStyleKey('fieldId')
