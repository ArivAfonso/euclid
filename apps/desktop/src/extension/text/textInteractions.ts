import type { Canvas, FabricObject } from 'fabric'
import { isRichTextbox, type Textbox } from '@/extension/object/Textbox'
import { displayLinkUrl, openLink } from './textLinks'
import { getFieldContext, type FieldContext } from './textFields'
import { refreshFields } from './richTextCommands'
import { emitTextEvent } from './textEvents'

/** Canvas events after which formatting state may have changed */
const CHANGE_EVENTS = [
  'text:selection:changed', 'text:changed', 'text:editing:entered', 'text:editing:exited',
  'object:modified', 'selection:created', 'selection:updated', 'selection:cleared',
] as const

const isMac = typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform)

/** Every rich text box on the canvas, including those inside groups */
export function richTextboxesIn(objects: FabricObject[]): Textbox[] {
  const found: Textbox[] = []
  for (const object of objects) {
    if (isRichTextbox(object)) found.push(object)
    const children = (object as any).getObjects?.() as FabricObject[] | undefined
    if (children?.length) found.push(...richTextboxesIn(children))
  }
  return found
}

/** Brings every field on the canvas up to date */
export function refreshCanvasFields(canvas: Canvas, context: FieldContext | null = getFieldContext()) {
  if (!context) return
  let changed = false
  for (const textbox of richTextboxesIn(canvas.getObjects())) changed = refreshFields(textbox, context) || changed
  if (changed) canvas.requestRenderAll()
}

/**
 * Canvas behaviour for rich text: hovering a link shows where it goes and
 * Ctrl/⌘+click opens it; fields refresh when a text box joins the canvas
 * (page load, paste, undo); pending caret formatting ends when the caret moves.
 */
export class TextInteractions {
  private showingTitle = false

  constructor(private canvas: Canvas) {
    canvas.on('mouse:down:before', this.onMouseDown as any)
    canvas.on('mouse:move', this.onMouseMove as any)
    canvas.on('mouse:out', this.clearHover)
    canvas.on('object:added', this.onObjectAdded as any)
    canvas.on('text:selection:changed', this.onSelectionChanged as any)
    CHANGE_EVENTS.forEach((name) => canvas.on(name as any, this.emitChange))
    canvas.on('after:render', this.emitRender)
  }

  private emitChange = () => emitTextEvent('change')
  private emitRender = () => emitTextEvent('render')

  private linkAt(target: unknown, e: MouseEvent): string | undefined {
    return isRichTextbox(target) ? target.getLinkAtPointer(e as any) : undefined
  }

  private onMouseDown = ({ e, target }: { e: MouseEvent; target?: FabricObject }) => {
    if (!(e.ctrlKey || e.metaKey)) return
    const url = this.linkAt(target, e)
    if (url) openLink(url)
  }

  private onMouseMove = ({ e, target }: { e: MouseEvent; target?: FabricObject }) => {
    const url = this.linkAt(target, e)
    if (!url) {
      this.clearHover()
      return
    }
    this.canvas.upperCanvasEl.title = `${displayLinkUrl(url)} · ${isMac ? '⌘' : 'Ctrl'}+click to open`
    this.showingTitle = true
    if (e.ctrlKey || e.metaKey) this.canvas.setCursor('pointer')
  }

  private clearHover = () => {
    if (!this.showingTitle) return
    this.canvas.upperCanvasEl.title = ''
    this.showingTitle = false
  }

  private onObjectAdded = ({ target }: { target: FabricObject }) => {
    if (!isRichTextbox(target)) return
    const context = getFieldContext()
    if (context) refreshFields(target, context)
  }

  private onSelectionChanged = ({ target }: { target: FabricObject }) => {
    if (isRichTextbox(target)) target._pendingStyle = undefined
  }

  dispose() {
    this.canvas.off('mouse:down:before', this.onMouseDown as any)
    this.canvas.off('mouse:move', this.onMouseMove as any)
    this.canvas.off('mouse:out', this.clearHover)
    this.canvas.off('object:added', this.onObjectAdded as any)
    this.canvas.off('text:selection:changed', this.onSelectionChanged as any)
    CHANGE_EVENTS.forEach((name) => this.canvas.off(name as any, this.emitChange))
    this.canvas.off('after:render', this.emitRender)
    this.clearHover()
    // The UI re-reads state: this canvas is going away
    emitTextEvent('change')
  }
}
