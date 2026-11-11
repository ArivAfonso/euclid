import { Textbox as OriginTextbox, classRegistry, Point, Color, util } from "fabric"
import type { TPointerEvent } from "fabric"
import { EffectItem } from "@/types/common"
import { renderTextFillLayers } from "@/extension/effects/paintLayers"
import {
  LINK_COLOR, LIST_INDENT_EM, MAX_COLUMNS, MAX_LIST_LEVEL, MIN_FIT_SCALE, RICH_TEXT_PROPERTIES,
  type AutoFitMode, type ParagraphStyle, type ParagraphStyles, type VerticalAlign,
} from "@/extension/text/richTextTypes"
import { computeListMarkers } from "@/extension/text/listMarkers"
import { balanceColumns, packColumns, type StackedLine } from "@/extension/text/columnLayout"
import { cloneParagraphStyles, patchParagraphStyles, pruneParagraphStyles, shiftParagraphStyles } from "@/extension/text/paragraphStyles"
import { stylesToRanges } from "@/extension/text/styleSerialization"
import { runTextCommand, shortcutCommand } from "@/extension/text/textCommands"

/** Where one wrapped line sits. Lengths are object px; `top` is from the top of the text block */
interface LineBox {
  /** Paragraph (hard line) the line belongs to */
  paragraph: number
  /** First / last wrapped line of its paragraph */
  first: boolean
  last: boolean
  column: number
  /** Left edge of the line's column */
  x: number
  /** Where text starts inside the column */
  indent: number
  /** Room for text: column width minus indent */
  width: number
  top: number
  /** Glyph height, fabric's heightOfLine / lineHeight */
  glyph: number
  /** Distance to the next line of the same paragraph */
  advance: number
  columnLast: boolean
  /** Spaces are stretched so the line fills its width */
  justified: boolean
  align: 'left' | 'center' | 'right'
  /** List bullet or number, on a paragraph's first line; x is inside the column */
  marker?: { text: string; x: number }
}

const EMPTY_PARAGRAPH: ParagraphStyle = Object.freeze({}) as ParagraphStyle
const SPACE = /[ \t\r]/
const SPACES = /[ \t\r]/g
/** Shading that marks fields while editing; not printed or exported */
const FIELD_SHADE = 'rgba(120, 120, 120, 0.18)'

const stripLinkLook = (style: any) => {
  delete style.link
  if (style.underline === true) delete style.underline
  if (style.fill === LINK_COLOR) delete style.fill
}

export class Textbox extends OriginTextbox {

  static textLayoutProperties = [...OriginTextbox.textLayoutProperties, ...RICH_TEXT_PROPERTIES]
  static cacheProperties = [...OriginTextbox.cacheProperties, ...RICH_TEXT_PROPERTIES]

  public effects?: EffectItem[];

  // `declare` so class fields don't reset what fabric's constructor sets from options
  /** Paragraph formatting by paragraph index. Replace it, never mutate it: snapshots share it */
  declare paragraphStyles: ParagraphStyles
  declare columns: number
  declare columnGap: number
  declare autoFit: AutoFitMode
  /** Frame height when autoFit is shrink or fixed; null while the box grows with its text */
  declare fixedHeight: number | null
  /** Where the text sits in a fixed box taller than it */
  declare verticalAlign: VerticalAlign

  /** Formatting for the next typed characters, set by formatting a collapsed caret */
  declare _pendingStyle?: Record<string, unknown>
  /** Rich text is inserting its own styled text (a field), which must be kept as given */
  declare _keepInsertedStyles?: boolean
  declare __lineLayout?: LineBox[]
  declare __contentHeight?: number
  declare _verticalOffset?: number
  /** Shrink-to-fit multiplier applied to every font size */
  declare _fitScale?: number

  constructor(text: string, options?: any) {
    super(text, options);
    this.effects = options.effects
    // Fabric's constructor already laid the text out with these (missing ones read as defaults)
    this.paragraphStyles = cloneParagraphStyles(options?.paragraphStyles)
    this.columns = options?.columns ?? 1
    this.columnGap = options?.columnGap ?? Math.round(this.fontSize)
    this.autoFit = options?.autoFit ?? 'grow'
    this.fixedHeight = options?.fixedHeight ?? null
    this.verticalAlign = options?.verticalAlign ?? 'top'
  }

  // ─── Rich layout settings ────────────────────────────────────

  /** Rich layout covers left-to-right text that isn't set on a path; the rest is fabric's own */
  _usesRichLayout(): boolean {
    return this.direction !== 'rtl' && !this.path
  }

  _paragraph(paragraph: number): ParagraphStyle {
    return this.paragraphStyles?.[paragraph] ?? EMPTY_PARAGRAPH
  }

  _scale(): number {
    return this._fitScale || 1
  }

  _columnCount(): number {
    return Math.max(1, Math.min(MAX_COLUMNS, Math.round(this.columns || 1)))
  }

  _columnGap(): number {
    return this._columnCount() > 1 ? Math.max(0, this.columnGap ?? this.fontSize) : 0
  }

  _columnWidth(): number {
    const n = this._columnCount()
    return Math.max(1, (this.width - this._columnGap() * (n - 1)) / n)
  }

  /** One list level, and one indent step: a multiple of the font size */
  listStep(): number {
    return this.fontSize * LIST_INDENT_EM * this._scale()
  }

  _fixedBoxHeight(): number {
    return this.autoFit && this.autoFit !== 'grow' && (this.fixedHeight ?? 0) > 0 ? this.fixedHeight! : 0
  }

  _paragraphIndents(paragraph: number): { first: number; rest: number; markerX?: number } {
    const style = this._paragraph(paragraph)
    const s = this._scale()
    const base = Math.max(0, (style.indent ?? 0) * s)
    if (style.list) {
      const step = this.listStep()
      const level = Math.max(0, Math.min(MAX_LIST_LEVEL, style.list.level))
      const text = base + (level + 1) * step
      return { first: text, rest: text, markerX: base + level * step }
    }
    return { first: Math.max(0, base + (style.firstLine ?? 0) * s), rest: base }
  }

  /** Alignment of a paragraph; fabric's justify-* values justify all but the last line */
  _resolveAlign(paragraph: number): { justify: boolean; align: 'left' | 'center' | 'right' } {
    switch (this._paragraph(paragraph).align ?? this.textAlign) {
      case 'center': return { justify: false, align: 'center' }
      case 'right': return { justify: false, align: 'right' }
      case 'justify':
      case 'justify-left': return { justify: true, align: 'left' }
      case 'justify-center': return { justify: true, align: 'center' }
      case 'justify-right': return { justify: true, align: 'right' }
      default: return { justify: false, align: 'left' }
    }
  }

  // ─── Shrink to fit: every font size goes through these ───────

  getValueOfPropertyAt(lineIndex: number, charIndex: number, property: any): any {
    const value = super.getValueOfPropertyAt(lineIndex, charIndex, property)
    const s = this._fitScale
    if (s && s !== 1 && (property === 'fontSize' || property === 'deltaY')) return (value as number) * s
    return value
  }

  getCompleteStyleDeclaration(lineIndex: number, charIndex: number): any {
    const declaration = super.getCompleteStyleDeclaration(lineIndex, charIndex)
    const s = this._fitScale
    if (!s || s === 1) return declaration
    return { ...declaration, fontSize: declaration.fontSize * s, deltaY: (declaration.deltaY ?? 0) * s }
  }

  // ─── Layout ──────────────────────────────────────────────────

  initDimensions() {
    if (!this.initialized) return
    if (!this._usesRichLayout()) {
      this.__lineLayout = undefined
      this._fitScale = 1
      this._verticalOffset = 0
      return super.initDimensions()
    }
    this.isEditing && this.initDelayedCursor()
    this._fitScale = 1
    this._layoutText()

    const box = this._fixedBoxHeight()
    if (this.autoFit === 'shrink' && box > 0 && (this.__contentHeight ?? 0) > box) {
      // Wrapping changes with size, so search for the largest scale that fits
      let lo = MIN_FIT_SCALE
      let hi = 1
      for (let i = 0; i < 12; i++) {
        this._fitScale = (lo + hi) / 2
        this._layoutText()
        if ((this.__contentHeight ?? 0) <= box) lo = this._fitScale
        else hi = this._fitScale
      }
      this._fitScale = lo
      this._layoutText()
    }

    const content = this.__contentHeight ?? 0
    const room = box > 0 ? box - content : 0
    this._verticalOffset = room > 0
      ? (this.verticalAlign === 'middle' ? room / 2 : this.verticalAlign === 'bottom' ? room : 0)
      : 0
    this.height = box > 0 ? box : content
  }

  _layoutText() {
    this.__lineLayout = undefined
    this._clearCache()
    this.dynamicMinWidth = 0
    this._styleMap = this._generateStyleMap(this._splitText())
    if (this.dynamicMinWidth > this.width) {
      this._set('width', this.dynamicMinWidth)
    }
    const pruned = pruneParagraphStyles(this.paragraphStyles ?? {}, this._unwrappedTextLines.length)
    if (pruned !== this.paragraphStyles) this.paragraphStyles = pruned
    this.__lineLayout = this._computeLineBoxes()
    this._justifyLines()
    this._placeLines()
  }

  /** Wraps each paragraph to its column, less its indents (the first line can differ) */
  _wrapText(lines: string[], desiredWidth: number): string[][] {
    if (!this._usesRichLayout()) return super._wrapText(lines, desiredWidth)
    this.isWrapping = true
    const data = this.getGraphemeDataForRender(lines)
    const columnWidth = this._columnWidth()
    const additionalSpace = this._getWidthOfCharSpacing()
    const wrapped: string[][] = []
    let needed = 0
    for (let i = 0; i < data.wordsData.length; i++) {
      const { first, rest } = this._paragraphIndents(i)
      wrapped.push(...this._wrapParagraph(i, columnWidth - first, columnWidth - rest, data))
      const longestWord = Math.max(0, ...data.wordsData[i].map((word) => word.width))
      needed = Math.max(needed, longestWord - additionalSpace + Math.max(first, rest))
    }
    // The box must be wide enough for the longest word in every column
    const n = this._columnCount()
    const minimum = needed * n + this._columnGap() * (n - 1)
    if (minimum > this.dynamicMinWidth) this.dynamicMinWidth = minimum
    this.isWrapping = false
    return wrapped
  }

  /** Fabric's _wrapLine with a separate width for the first line */
  _wrapParagraph(
    lineIndex: number,
    firstWidth: number,
    restWidth: number,
    { largestWordWidth, wordsData }: { largestWordWidth: number; wordsData: { word: string[]; width: number }[][] },
  ): string[][] {
    const additionalSpace = this._getWidthOfCharSpacing()
    const splitByGrapheme = this.splitByGrapheme
    const graphemeLines: string[][] = []
    const infix = splitByGrapheme ? '' : ' '
    let lineWidth = 0
    let line: string[] = []
    let offset = 0
    let infixWidth = 0
    let lineJustStarted = true
    const data = wordsData[lineIndex]
    let i
    for (i = 0; i < data.length; i++) {
      const { word, width: wordWidth } = data[i]
      offset += word.length
      lineWidth += infixWidth + wordWidth - additionalSpace
      const limit = Math.max(graphemeLines.length ? restWidth : firstWidth, largestWordWidth)
      if (lineWidth > limit && !lineJustStarted) {
        graphemeLines.push(line)
        line = []
        lineWidth = wordWidth
        lineJustStarted = true
      } else {
        lineWidth += additionalSpace
      }
      if (!lineJustStarted && !splitByGrapheme) {
        line.push(infix)
      }
      line = line.concat(word)
      infixWidth = splitByGrapheme ? 0 : this._measureWord([infix], lineIndex, offset)
      offset++
      lineJustStarted = false
    }
    i && graphemeLines.push(line)
    return graphemeLines
  }

  _computeLineBoxes(): LineBox[] {
    const columnWidth = this._columnWidth()
    const markers = computeListMarkers(this.paragraphStyles ?? {}, this._unwrappedTextLines.length)
    const boxes: LineBox[] = []
    for (let i = 0; i < this._textLines.length; i++) {
      const paragraph = this._styleMap[i]?.line ?? i
      const first = i === 0 || this._styleMap[i - 1]?.line !== paragraph
      const last = this.isEndOfWrapping(i)
      const indents = this._paragraphIndents(paragraph)
      const indent = first ? indents.first : indents.rest
      const { justify, align } = this._resolveAlign(paragraph)
      const style = this._paragraph(paragraph)
      const glyph = this.getHeightOfLine(i) / this.lineHeight
      const justified = justify && !last && SPACE.test(this.textLines[i])
      const markerText = first ? markers.get(paragraph) : undefined
      boxes.push({
        paragraph,
        first,
        last,
        column: 0,
        x: 0,
        indent,
        width: Math.max(0, columnWidth - indent),
        top: 0,
        glyph,
        advance: glyph * (style.lineSpacing ?? this.lineHeight),
        columnLast: false,
        justified,
        align: justify && !last ? 'left' : align,
        ...(markerText !== undefined && indents.markerX !== undefined ? { marker: { text: markerText, x: indents.markerX } } : {}),
      })
    }
    return boxes
  }

  /** Stretches the spaces of justified lines (fabric's enlargeSpaces, per line width) */
  _justifyLines() {
    const boxes = this.__lineLayout
    if (!boxes) return
    for (let i = 0; i < boxes.length; i++) {
      if (!boxes[i].justified) continue
      const line = this._textLines[i]
      const lineWidth = this.getLineWidth(i)
      const spaces = this.textLines[i].match(SPACES)
      if (lineWidth >= boxes[i].width || !spaces) continue
      const diffSpace = (boxes[i].width - lineWidth) / spaces.length
      let accumulated = 0
      for (let j = 0; j <= line.length; j++) {
        const bound = this.__charBounds[i][j]
        if (SPACE.test(line[j])) {
          bound.width += diffSpace
          bound.kernedWidth += diffSpace
          bound.left += accumulated
          accumulated += diffSpace
        } else {
          bound.left += accumulated
        }
      }
    }
  }

  enlargeSpaces() {
    if (this.__lineLayout) this._justifyLines()
    else super.enlargeSpaces()
  }

  /** Stacks lines with paragraph spacing, then splits them into columns */
  _placeLines() {
    const boxes = this.__lineLayout!
    const s = this._scale()
    const stacked: StackedLine[] = []
    let y = 0
    for (let i = 0; i < boxes.length; i++) {
      const box = boxes[i]
      if (box.first && i > 0) {
        y += ((this._paragraph(boxes[i - 1].paragraph).spaceAfter ?? 0) + (this._paragraph(box.paragraph).spaceBefore ?? 0)) * s
      }
      stacked.push({ top: y, glyph: box.glyph })
      y += box.advance
    }

    const columns = this._columnCount()
    const fixed = this._fixedBoxHeight()
    const placements = columns === 1
      ? stacked.map((line) => ({ column: 0, top: line.top }))
      : fixed > 0
        // A fixed box fills its columns in order; what doesn't fit stays in the last
        ? packColumns(stacked, columns, fixed, true)!
        : balanceColumns(stacked, columns)

    const pitch = this._columnWidth() + this._columnGap()
    let content = 0
    for (let i = 0; i < boxes.length; i++) {
      const { column, top } = placements[i]
      boxes[i].column = column
      boxes[i].top = top
      boxes[i].x = column * pitch
      boxes[i].columnLast = i === boxes.length - 1 || placements[i + 1].column !== column
      content = Math.max(content, top + boxes[i].glyph)
    }
    this.__contentHeight = content
  }

  calcTextHeight(): number {
    return this.__lineLayout ? this.__contentHeight ?? 0 : super.calcTextHeight()
  }

  _getLineLeftOffset(lineIndex: number): number {
    const box = this.__lineLayout?.[lineIndex]
    if (!box) return super._getLineLeftOffset(lineIndex)
    if (box.justified) return box.x + box.indent
    const diff = box.width - this.getLineWidth(lineIndex)
    return box.x + box.indent + (box.align === 'center' ? diff / 2 : box.align === 'right' ? diff : 0)
  }

  /** Whether any character has a style property (fabric's styleHas without a line) */
  _styleHasAnywhere(property: string): boolean {
    return (this.styleHas as (property: string, lineIndex?: number) => boolean).call(this, property)
  }

  /** A fixed frame hides text past its edges (not while typing, so you can see what you type) */
  _render(ctx: CanvasRenderingContext2D) {
    const box = this._fixedBoxHeight()
    if (this.autoFit !== 'fixed' || !box || this.isEditing || (this.__contentHeight ?? 0) + (this._verticalOffset || 0) <= box) {
      return super._render(ctx)
    }
    ctx.save()
    ctx.beginPath()
    ctx.rect(-this.width / 2, -this.height / 2, this.width, this.height)
    ctx.clip()
    super._render(ctx)
    ctx.restore()
  }

  /** Top of the text block inside the box (vertical alignment of a fixed box) */
  _textTop(): number {
    return this._getTopOffset() + (this._verticalOffset || 0)
  }

  // ─── Rendering ───────────────────────────────────────────────

  _renderTextCommon(ctx: CanvasRenderingContext2D, method: 'fillText' | 'strokeText') {
    const boxes = this.__lineLayout
    if (!boxes) return super._renderTextCommon(ctx, method)
    ctx.save()
    const left = this._getLeftOffset()
    const top = this._textTop()
    const textAlign = this.textAlign
    for (let i = 0; i < boxes.length; i++) {
      const box = boxes[i]
      // Fabric passes the bottom of the glyph area and lifts the baseline from there
      const glyphBottom = top + box.top + box.glyph
      if (box.marker) {
        this._renderChar(method, ctx, i, 0, box.marker.text, left + box.x + box.marker.x, glyphBottom - box.glyph * this._fontSizeFraction)
      }
      // Fabric only places stretched spaces when the whole box is justified
      if (box.justified && !textAlign.includes('justify')) this.textAlign = 'justify'
      this._renderTextLine(method, ctx, this._textLines[i], left + this._getLineLeftOffset(i), glyphBottom, i)
      this.textAlign = textAlign
    }
    ctx.restore()
  }

  /** Fills each run of characters on a line that share a colour (fabric's background logic) */
  _fillCharRuns(ctx: CanvasRenderingContext2D, lineIndex: number, lineLeft: number, lineTop: number, height: number, colorAt: (charIndex: number) => string | undefined) {
    const length = this._textLines[lineIndex].length
    if (!length) return
    const bounds = this.__charBounds[lineIndex]
    let runStart = 0
    let runWidth = 0
    let runColor = colorAt(0)
    let color = runColor
    for (let j = 0; j < length; j++) {
      const bound = bounds[j]
      color = colorAt(j)
      if (color !== runColor) {
        if (runColor) {
          ctx.fillStyle = runColor
          ctx.fillRect(lineLeft + runStart, lineTop, runWidth, height)
        }
        runStart = bound.left
        runWidth = bound.width
        runColor = color
      } else {
        runWidth += bound.kernedWidth
      }
    }
    if (color) {
      ctx.fillStyle = color
      ctx.fillRect(lineLeft + runStart, lineTop, runWidth, height)
    }
  }

  _renderTextLinesBackground(ctx: CanvasRenderingContext2D) {
    const boxes = this.__lineLayout
    if (!boxes) return super._renderTextLinesBackground(ctx)
    const shadeFields = this.isEditing && this._hasCharStyleKey('fieldId')
    if (!this.textBackgroundColor && !this._styleHasAnywhere('textBackgroundColor') && !shadeFields) return
    const originalFill = ctx.fillStyle
    const left = this._getLeftOffset()
    const top = this._textTop()
    for (let i = 0; i < boxes.length; i++) {
      const lineLeft = left + this._getLineLeftOffset(i)
      const lineTop = top + boxes[i].top
      if (this.textBackgroundColor || this.styleHas('textBackgroundColor', i)) {
        this._fillCharRuns(ctx, i, lineLeft, lineTop, boxes[i].glyph, (j) => this.getValueOfPropertyAt(i, j, 'textBackgroundColor'))
      }
      if (shadeFields) {
        this._fillCharRuns(ctx, i, lineLeft, lineTop, boxes[i].glyph, (j) => ((this._getStyleDeclaration(i, j) as any).fieldId ? FIELD_SHADE : undefined))
      }
    }
    ctx.fillStyle = originalFill
    // Like fabric: with a text background, nothing else casts a shadow
    this._removeShadow(ctx)
  }

  _renderTextDecoration(ctx: CanvasRenderingContext2D, type: 'underline' | 'linethrough' | 'overline') {
    const boxes = this.__lineLayout
    if (!boxes) return super._renderTextDecoration(ctx, type)
    if (!this[type] && !this._styleHasAnywhere(type)) return
    const left = this._getLeftOffset()
    const top = this._textTop()
    const charSpacing = this._getWidthOfCharSpacing()
    const offsetAligner = type === 'linethrough' ? 0.5 : type === 'overline' ? 1 : 0
    const offsetY = this.offsets[type]
    for (let i = 0; i < boxes.length; i++) {
      if (!this[type] && !this.styleHas(type, i)) continue
      const line = this._textLines[i]
      const lineLeft = left + this._getLineLeftOffset(i)
      const lineTop = top + boxes[i].top + boxes[i].glyph * (1 - this._fontSizeFraction)
      let boxStart = 0
      let boxWidth = 0
      let lastDecoration = this.getValueOfPropertyAt(i, 0, type)
      let lastFill = this.getValueOfPropertyAt(i, 0, 'fill')
      let lastThickness = this.getValueOfPropertyAt(i, 0, 'textDecorationThickness')
      let currentDecoration = lastDecoration
      let currentFill = lastFill
      let currentThickness = lastThickness
      let size = this.getHeightOfChar(i, 0)
      let dy = this.getValueOfPropertyAt(i, 0, 'deltaY')
      for (let j = 0; j < line.length; j++) {
        const charBox = this.__charBounds[i][j]
        currentDecoration = this.getValueOfPropertyAt(i, j, type)
        currentFill = this.getValueOfPropertyAt(i, j, 'fill')
        currentThickness = this.getValueOfPropertyAt(i, j, 'textDecorationThickness')
        const currentSize = this.getHeightOfChar(i, j)
        const currentDy = this.getValueOfPropertyAt(i, j, 'deltaY')
        if ((currentDecoration !== lastDecoration || currentFill !== lastFill || currentSize !== size ||
          currentThickness !== lastThickness || currentDy !== dy) && boxWidth > 0) {
          const thickness = (this.fontSize * lastThickness) / 1000
          if (lastDecoration && lastFill && lastThickness) {
            ctx.fillStyle = lastFill as string
            ctx.fillRect(lineLeft + boxStart, lineTop + offsetY * size + dy - offsetAligner * thickness, boxWidth, thickness)
          }
          boxStart = charBox.left
          boxWidth = charBox.width
          lastDecoration = currentDecoration
          lastThickness = currentThickness
          lastFill = currentFill
          size = currentSize
          dy = currentDy
        } else {
          boxWidth += charBox.kernedWidth
        }
      }
      const thickness = (this.fontSize * currentThickness) / 1000
      if (currentDecoration && currentFill && currentThickness) {
        ctx.fillStyle = currentFill as string
        ctx.fillRect(lineLeft + boxStart, lineTop + offsetY * size + dy - offsetAligner * thickness, boxWidth - charSpacing, thickness)
      }
    }
    this._removeShadow(ctx)
  }

  // ─── Cursor, selection, pointer ──────────────────────────────

  __getCursorBoundariesOffsets(index: number): { left: number; top: number } {
    const boxes = this.__lineLayout
    if (!boxes) return super.__getCursorBoundariesOffsets(index)
    const { charIndex, lineIndex } = this.get2DCursorLocation(index)
    const box = boxes[lineIndex]
    if (!box) return super.__getCursorBoundariesOffsets(index)
    let leftOffset = this.__charBounds[lineIndex]?.[charIndex]?.left ?? 0
    if (this.charSpacing !== 0 && charIndex === this._textLines[lineIndex].length) {
      leftOffset -= this._getWidthOfCharSpacing()
    }
    return {
      top: (this._verticalOffset || 0) + box.top,
      left: this._getLineLeftOffset(lineIndex) + (leftOffset > 0 ? leftOffset : 0),
    }
  }

  _renderSelection(ctx: CanvasRenderingContext2D, selection: { selectionStart: number; selectionEnd: number }, boundaries: any) {
    const boxes = this.__lineLayout
    if (!boxes) return super._renderSelection(ctx, selection, boundaries)
    const start = this.get2DCursorLocation(selection.selectionStart)
    const end = this.get2DCursorLocation(selection.selectionEnd)
    const startLine = start.lineIndex
    const endLine = end.lineIndex
    const startChar = Math.max(0, start.charIndex)
    const endChar = Math.max(0, end.charIndex)
    const top = boundaries.top + (this._verticalOffset || 0)
    for (let i = startLine; i <= endLine; i++) {
      const box = boxes[i]
      if (!box) continue
      let boxStart = 0
      let boxEnd = 0
      if (i === startLine) boxStart = this.__charBounds[startLine][startChar].left
      if (i >= startLine && i < endLine) {
        boxEnd = box.justified ? box.width : this.getLineWidth(i) || 5
      } else if (i === endLine) {
        if (endChar === 0) {
          boxEnd = this.__charBounds[endLine][endChar].left
        } else {
          const bound = this.__charBounds[endLine][endChar - 1]
          boxEnd = bound.left + bound.width - this._getWidthOfCharSpacing()
        }
      }
      // A highlighted line covers its leading too, except where the column or selection ends
      let height = i === endLine || box.columnLast ? box.glyph : Math.max(box.glyph, box.advance)
      let extraTop = 0
      if (this.inCompositionMode) {
        ctx.fillStyle = this.compositionColor || 'black'
        extraTop = height
        height = 1
      } else {
        ctx.fillStyle = this.selectionColor
      }
      ctx.fillRect(boundaries.left + this._getLineLeftOffset(i) + boxStart, top + box.top + extraTop, boxEnd - boxStart, height)
    }
  }

  /** Pointer in text coordinates: origin at the text block's top-left */
  _textPointFromEvent(e: TPointerEvent): Point {
    return this.canvas!.getScenePoint(e)
      .transform(util.invertTransform(this.calcTransformMatrix()))
      .add(new Point(-this._getLeftOffset(), -this._textTop()))
  }

  /** The line under a point: in the point's column, the last line starting above it */
  _lineIndexAt(x: number, y: number): number {
    const boxes = this.__lineLayout!
    const columns = this._columnCount()
    const gap = this._columnGap()
    const column = columns === 1 ? 0 : Math.max(0, Math.min(columns - 1, Math.floor((x + gap / 2) / (this._columnWidth() + gap))))
    let found = -1
    for (let i = 0; i < boxes.length; i++) {
      if (boxes[i].column !== column) continue
      if (found === -1 || boxes[i].top <= y) found = i
    }
    return found === -1 ? boxes.length - 1 : found
  }

  /** Selection index where a line starts */
  _lineStartIndex(lineIndex: number): number {
    let index = 0
    for (let i = 0; i < lineIndex; i++) index += this._textLines[i].length + this.missingNewlineOffset(i)
    return index
  }

  getSelectionStartFromPointer(e: TPointerEvent): number {
    if (!this.__lineLayout) return super.getSelectionStartFromPointer(e)
    const { x, y } = this._textPointFromEvent(e)
    const lineIndex = this._lineIndexAt(x, y)
    const chars = this.__charBounds[lineIndex]
    let charIndex = this._lineStartIndex(lineIndex)
    let width = this._getLineLeftOffset(lineIndex)
    for (let j = 0; j < this._textLines[lineIndex].length; j++) {
      const widthAfter = width + chars[j].kernedWidth
      if (x <= widthAfter) {
        // Past the middle of a character puts the caret after it
        if (Math.abs(x - widthAfter) <= Math.abs(x - width)) charIndex++
        break
      }
      width = widthAfter
      charIndex++
    }
    return Math.min(charIndex, this._text.length)
  }

  /** Wrapped line and character under a pointer, or null between or beyond characters */
  charAtPointer(e: TPointerEvent): { lineIndex: number; charIndex: number } | null {
    if (!this.__lineLayout || !this.canvas) return null
    const { x, y } = this._textPointFromEvent(e)
    const lineIndex = this._lineIndexAt(x, y)
    const box = this.__lineLayout[lineIndex]
    if (y < box.top || y > box.top + box.glyph) return null
    let left = this._getLineLeftOffset(lineIndex)
    for (let j = 0; j < this._textLines[lineIndex].length; j++) {
      const right = left + this.__charBounds[lineIndex][j].kernedWidth
      if (x >= left && x < right) return { lineIndex, charIndex: j }
      left = right
    }
    return null
  }

  /** Hyperlink under the pointer */
  getLinkAtPointer(e: TPointerEvent): string | undefined {
    const at = this.charAtPointer(e)
    return at ? (this._getStyleDeclaration(at.lineIndex, at.charIndex) as any).link : undefined
  }

  /** Linked runs in object coordinates (origin at the centre), for PDF link annotations */
  getLinkRects(): { url: string; left: number; top: number; width: number; height: number }[] {
    const boxes = this.__lineLayout
    if (!boxes) return []
    const rects: { url: string; left: number; top: number; width: number; height: number }[] = []
    const left = this._getLeftOffset()
    const top = this._textTop()
    for (let i = 0; i < boxes.length; i++) {
      const line = this._textLines[i]
      const lineLeft = left + this._getLineLeftOffset(i)
      let run: { url: string; start: number; width: number } | null = null
      for (let j = 0; j <= line.length; j++) {
        const url: string | undefined = j < line.length ? (this._getStyleDeclaration(i, j) as any).link : undefined
        if (run && url !== run.url) {
          rects.push({ url: run.url, left: lineLeft + run.start, top: top + boxes[i].top, width: run.width, height: boxes[i].glyph })
          run = null
        }
        if (url) {
          const bound = this.__charBounds[i][j]
          if (run) run.width += bound.kernedWidth
          else run = { url, start: bound.left, width: bound.kernedWidth }
        }
      }
    }
    return rects
  }

  // ─── Character styles while editing ──────────────────────────

  _hasCharStyleKey(key: string): boolean {
    for (const line of Object.values(this.styles ?? {})) {
      for (const style of Object.values(line)) if ((style as any)[key] !== undefined) return true
    }
    return false
  }

  /** Style object of a character by selection index (unwrapped lines), if it has one */
  charStyleAt(index: number): Record<string, any> | undefined {
    const { lineIndex, charIndex } = this.get2DCursorLocation(index, true)
    return (this.styles[lineIndex] as any)?.[charIndex]
  }

  insertNewStyleBlock(insertedText: string[], start: number, copiedStyle?: any[]) {
    if (this._keepInsertedStyles) return super.insertNewStyleBlock(insertedText, start, copiedStyle)
    const at = this.get2DCursorLocation(start, true)
    const lineStyles: any = this.styles[at.lineIndex]
    const before = at.charIndex > 0 ? lineStyles?.[at.charIndex - 1] : undefined
    const after = lineStyles?.[at.charIndex]
    super.insertNewStyleBlock(insertedText, start, copiedStyle)

    const typed = !copiedStyle
    const pending = typed ? this._pendingStyle : undefined
    // Typing right after a link carries on as plain text
    const leavingLink = typed && before?.link && after?.link !== before.link
    let line = at.lineIndex
    let char = at.charIndex
    for (const grapheme of insertedText) {
      if (grapheme === '\n') {
        line++
        char = 0
        continue
      }
      const style: any = (this.styles[line] as any)?.[char]
      if (style) {
        // Fields are inserted whole; typed or pasted text never joins one
        delete style.field
        delete style.fieldId
        delete style.fieldFormat
        if (leavingLink) stripLinkLook(style)
      }
      if (pending) {
        if (!this.styles[line]) this.styles[line] = {}
        ;(this.styles[line] as any)[char] = { ...((this.styles[line] as any)[char] ?? {}), ...pending }
      }
      char++
    }
    if (pending) this._pendingStyle = undefined
  }

  removeStyleFromTo(start: number, end: number) {
    const removedFields = new Set<string>()
    if (!this._keepInsertedStyles) {
      let { lineIndex: line, charIndex: char } = this.get2DCursorLocation(start, true)
      for (let i = start; i < end && line < this._unwrappedTextLines.length; i++) {
        // An index at the end of a line is its newline
        if (char >= this._unwrappedTextLines[line].length) {
          line++
          char = 0
          continue
        }
        const id = (this.styles[line] as any)?.[char]?.fieldId
        if (id) removedFields.add(id)
        char++
      }
    }
    super.removeStyleFromTo(start, end)
    if (!removedFields.size) return
    // What is left of a partly deleted field becomes plain text
    for (const line of Object.values(this.styles)) {
      for (const style of Object.values(line) as any[]) {
        if (removedFields.has(style.fieldId)) {
          delete style.field
          delete style.fieldId
          delete style.fieldFormat
        }
      }
    }
  }

  shiftLineStyles(lineIndex: number, offset: number) {
    super.shiftLineStyles(lineIndex, offset)
    this.paragraphStyles = shiftParagraphStyles(this.paragraphStyles ?? {}, lineIndex, offset)
  }

  // ─── Paragraphs ──────────────────────────────────────────────

  /** Paragraphs the caret or selection touches; all of them when not editing */
  selectedParagraphs(): number[] {
    const count = this._unwrappedTextLines?.length ?? 1
    if (!this.isEditing) return Array.from({ length: count }, (_, i) => i)
    const first = this.get2DCursorLocation(this.selectionStart, true).lineIndex
    const last = this.get2DCursorLocation(this.selectionEnd, true).lineIndex
    return Array.from({ length: last - first + 1 }, (_, i) => first + i)
  }

  setParagraphStyles(paragraphs: number[], patch: Partial<ParagraphStyle>) {
    this.set('paragraphStyles', patchParagraphStyles(this.paragraphStyles ?? {}, paragraphs, patch))
    this.set('dirty', true)
    if (this.isEditing) this._updateTextarea()
    this.canvas?.requestRenderAll()
  }

  /** Bakes a resize into the rich text lengths, the way font size and width are baked */
  scaleRichMetrics(scaleX: number, scaleY: number) {
    const scaled: ParagraphStyles = {}
    for (const [key, style] of Object.entries(this.paragraphStyles ?? {})) {
      scaled[Number(key)] = {
        ...style,
        ...(style.indent !== undefined ? { indent: style.indent * scaleX } : {}),
        ...(style.firstLine !== undefined ? { firstLine: style.firstLine * scaleX } : {}),
        ...(style.spaceBefore !== undefined ? { spaceBefore: style.spaceBefore * scaleY } : {}),
        ...(style.spaceAfter !== undefined ? { spaceAfter: style.spaceAfter * scaleY } : {}),
      }
    }
    this.set({
      paragraphStyles: scaled,
      columnGap: (this.columnGap ?? 0) * scaleX,
      fixedHeight: this.fixedHeight ? this.fixedHeight * scaleY : this.fixedHeight,
    })
  }

  // ─── Keyboard ────────────────────────────────────────────────

  onKeyDown(e: KeyboardEvent) {
    if (this.isEditing && this._handleRichKey(e)) {
      e.preventDefault()
      e.stopImmediatePropagation()
      this.canvas?.requestRenderAll()
      return
    }
    super.onKeyDown(e)
  }

  _handleRichKey(e: KeyboardEvent): boolean {
    const mod = e.ctrlKey || e.metaKey
    const collapsed = this.selectionStart === this.selectionEnd
    if (e.key === 'Enter' && !mod && !e.shiftKey && collapsed) {
      // Enter on an empty list item ends the list
      const { lineIndex } = this.get2DCursorLocation(this.selectionStart, true)
      if (this._paragraph(lineIndex).list && !this._unwrappedTextLines[lineIndex].length) {
        this.setParagraphStyles([lineIndex], { list: undefined })
        return true
      }
    }
    if (e.key === 'Tab' && !mod && !e.altKey) {
      // Tab / Shift+Tab nest list items; elsewhere Tab keeps fabric's meaning
      const paragraphs = this.selectedParagraphs()
      if (paragraphs.some((p) => this._paragraph(p).list)) {
        const next = { ...this.paragraphStyles }
        for (const p of paragraphs) {
          const list = this._paragraph(p).list
          if (list) next[p] = { ...next[p], list: { ...list, level: Math.max(0, Math.min(MAX_LIST_LEVEL, list.level + (e.shiftKey ? -1 : 1))) } }
        }
        this.set('paragraphStyles', next)
        this._updateTextarea()
        return true
      }
    }
    if (mod) {
      const command = shortcutCommand(e)
      if (command) return runTextCommand(command, this)
    }
    return false
  }

  // ─── Serialization ───────────────────────────────────────────

  toObject(propertiesToInclude: any[] = []): any {
    const object: any = super.toObject([...propertiesToInclude, ...RICH_TEXT_PROPERTIES] as any)
    // Snapshots must not share the live object
    object.paragraphStyles = cloneParagraphStyles(this.paragraphStyles)
    // Keep link and field boundaries that fabric's range merging would lose
    if (Array.isArray(object.styles)) {
      object.styles = stylesToRanges(this.styles as any, this.text, util.string.graphemeSplit)
    }
    return object
  }

  // ─── Effects (unchanged) ─────────────────────────────────────

  renderEffects() {
    // Effects are baked at render time (per-character), so the object must be
    // marked dirty for the change to be picked up from the render cache.
    this.set('dirty', true)
    this.canvas?.renderAll()
  }

  // Expand the render-cache canvas so offset strokes / shadows are not clipped.
  _getCacheCanvasDimensions() {
    const dims = super._getCacheCanvasDimensions()
    const pad = this._effectsCachePadding()
    if (pad > 0) {
      dims.width = Math.ceil(dims.width + pad * 2)
      dims.height = Math.ceil(dims.height + pad * 2)
      dims.x = dims.x + pad * 2
      dims.y = dims.y + pad * 2
    }
    return dims
  }

  private _effectsCachePadding(): number {
    if (!this.effects || this.effects.length === 0) return 0
    let pad = 0
    for (const item of this.effects) {
      if (item.visible === false) continue
      if (item.type === 1) {
        const blur = item.blur || 0
        pad = Math.max(pad, blur + Math.max(Math.abs(item.offsetX || 0), Math.abs(item.offsetY || 0)))
      } else if (item.type === 0) {
        const halfWidth = (item.strokeWidth || 0) / 2
        const ox = item.isSkew ? Math.abs(item.offsetX || 0) : 0
        const oy = item.isSkew ? Math.abs(item.offsetY || 0) : 0
        pad = Math.max(pad, halfWidth + Math.max(ox, oy))
      }
    }
    return pad
  }

  _renderChar(method: "fillText" | "strokeText", ctx: CanvasRenderingContext2D, lineIndex: number, charIndex: number, _char: string, left: number, top: number): void {
    if (this.effects && this.effects.length > 0) {
      for (let i = this.effects.length - 1; i >= 0; i--) {
        const item = this.effects[i]
        if (item.visible === false) continue
        if (item.type === 1) {
          // Shadow layer: drawn on the fill pass so it sits behind the glyphs.
          if (method !== 'fillText') continue
          ctx.save();
          ctx.fillStyle = typeof this.fill === 'string' ? this.fill : '#000000';
          ctx.shadowColor = item.shadowColor || 'rgba(0, 0, 0, 0.5)';
          ctx.shadowBlur = item.blur || 0;
          ctx.shadowOffsetX = item.offsetX || 0;
          ctx.shadowOffsetY = item.offsetY || 0;
          ctx.fillText(_char, left, top);
          ctx.restore()
        } else if (item.type === 0) {
          // Stroke layer with optional offset and corner join.
          ctx.save();
          if (item.isSkew) {
            ctx.translate(item.offsetX || 0, item.offsetY || 0);
          }
          ctx.strokeStyle = item.stroke;
          ctx.lineJoin = item.strokeLineJoin || 'miter';
          ctx.lineWidth = item.strokeWidth;
          ctx.strokeText(_char, left, top);
          ctx.restore()
        }
      }
    }
    super._renderChar(method, ctx, lineIndex, charIndex, _char, left, top)
    // Fill layers (the sidebar's extra fills) go over the glyph's own fill
    if (method === 'fillText') renderTextFillLayers(this, ctx, lineIndex, charIndex, _char, left, top)
  }

}

// ─── SVG export ────────────────────────────────────────────────
// Fabric's SVG line loop stacks lines by height; rich layout places them
// itself (columns, spacing, vertical alignment) and adds list markers.
const baseSVGTextAndBg = (Textbox.prototype as any)._getSVGTextAndBg
;(Textbox.prototype as any)._getSVGTextAndBg = function (this: Textbox & Record<string, any>, textTopOffset: number, textLeftOffset: number) {
  const boxes = this.__lineLayout
  if (!boxes) return baseSVGTextAndBg.call(this, textTopOffset, textLeftOffset)
  const textSpans: string[] = []
  const textBgRects: string[] = []
  if (this.backgroundColor) {
    const color = new Color(this.backgroundColor as string)
    textBgRects.push(`\t\t<rect fill="${color.toRgb()}" fill-opacity="${color.getAlpha()}" x="${-this.width / 2}" y="${-this.height / 2}" width="${this.width}" height="${this.height}"></rect>\n`)
  }
  const top = textTopOffset + (this._verticalOffset || 0)
  const textAlign = this.textAlign
  for (let i = 0; i < boxes.length; i++) {
    const box = boxes[i]
    const lineLeft = textLeftOffset + this._getLineLeftOffset(i)
    const lineTop = top + box.top
    if (this.textBackgroundColor || this.styleHas('textBackgroundColor', i)) {
      this._setSVGTextLineBg(textBgRects, i, lineLeft, lineTop)
    }
    if (box.marker) {
      textSpans.push(this._createTextCharSpan(box.marker.text, this._getStyleDeclaration(i, 0), textLeftOffset + box.x + box.marker.x, lineTop + box.glyph * (1 - this._fontSizeFraction), { width: 0 }))
    }
    if (box.justified && !textAlign.includes('justify')) this.textAlign = 'justify'
    this._setSVGTextLineText(textSpans, i, lineLeft, lineTop)
    this.textAlign = textAlign
  }
  return { textSpans, textBgRects }
}

// Extra fill / stroke / shadow layers this text can stack (see paintLayers)
;(Textbox.prototype as any).paintLayerKinds = ['fill', 'stroke', 'shadow']

/** Is this one of the editor's rich text boxes */
export const isRichTextbox = (object: unknown): object is Textbox => object instanceof Textbox

classRegistry.setClass(Textbox)
classRegistry.setSVGClass(Textbox)
