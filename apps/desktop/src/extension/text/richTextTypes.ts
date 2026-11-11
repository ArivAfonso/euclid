/**
 * Rich text formatting for the editor's Textbox: paragraph formatting, lists,
 * columns, autofit, fields and hyperlinks. Character formatting lives in
 * fabric's per-character `styles`; everything here is stored alongside it.
 */

export type ParagraphAlign = 'left' | 'center' | 'right' | 'justify'

export type ListType = 'bullet' | 'number'

export type BulletStyle = '•' | '◦' | '▪' | '–' | '➤' | '✓'
export type NumberStyle = 'decimal' | 'lower-alpha' | 'upper-alpha' | 'lower-roman' | 'upper-roman'

export interface ListSettings {
  type: ListType
  /** Nesting level, 0 = outermost */
  level: number
  /** Marker style; unset picks a style from the level */
  style?: BulletStyle | NumberStyle
}

/** Formatting of one paragraph (a hard line of the text). Lengths are in object px */
export interface ParagraphStyle {
  /** Unset follows the text box's own alignment */
  align?: ParagraphAlign
  /** Left indent of every line */
  indent?: number
  /** Extra indent of the first line; negative makes a hanging indent */
  firstLine?: number
  spaceBefore?: number
  spaceAfter?: number
  /** Line spacing multiplier; unset follows the text box's line height */
  lineSpacing?: number
  list?: ListSettings
}

export type ParagraphStyles = Record<number, ParagraphStyle>

/** grow: the box follows the text. shrink: the text scales down to fit a fixed box. fixed: fixed box, text may overflow */
export type AutoFitMode = 'grow' | 'shrink' | 'fixed'
export type VerticalAlign = 'top' | 'middle' | 'bottom'

export type FieldType = 'page' | 'pages' | 'date' | 'time' | 'title'
export type DateFieldFormat = 'short' | 'long' | 'iso'

/** Character style keys added by rich text, kept next to fabric's own keys */
export interface RichCharStyle {
  link?: string
  field?: FieldType
  /** Identifies one inserted field, so a refresh replaces exactly its characters */
  fieldId?: string
  fieldFormat?: DateFieldFormat
  /** Font size before superscript / subscript, restored when it is removed */
  scriptBase?: number
}

export const MAX_COLUMNS = 6
export const MAX_LIST_LEVEL = 8
/** List levels and indent steps are this many ems of the text box's font size */
export const LIST_INDENT_EM = 1.6
/** Text never shrinks below this share of its size when fitting a box */
export const MIN_FIT_SCALE = 0.1

/** Look given to linked text; removed again with the link if unchanged */
export const LINK_COLOR = '#2563eb'

/** Rich text properties of a Textbox, saved with it and part of its layout */
export const RICH_TEXT_PROPERTIES = ['paragraphStyles', 'columns', 'columnGap', 'autoFit', 'fixedHeight', 'verticalAlign'] as const

/** Character keys that are content, not formatting: clearing formatting keeps them */
export const CONTENT_STYLE_KEYS = ['link', 'field', 'fieldId', 'fieldFormat'] as const
