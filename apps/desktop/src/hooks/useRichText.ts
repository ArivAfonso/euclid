import { computed, onUnmounted, ref, toRaw, watch } from 'vue'
import { storeToRefs } from 'pinia'
import { useRoute } from 'vue-router'
import { nanoid } from 'nanoid'
import { util, type FabricObject } from 'fabric'
import { useMainStore, useTemplatesStore } from '@/store'
import useCanvas from '@/views/Canvas/useCanvas'
import useHistorySnapshot from '@/hooks/useHistorySnapshot'
import useProjects from '@/hooks/useProjects'
import { propertiesToInclude } from '@/configs/canvas'
import { isRichTextbox, Textbox } from '@/extension/object/Textbox'
import { VerticalText } from '@/extension/object/VerticalText'
import * as commands from '@/extension/text/richTextCommands'
import { refreshCanvasFields } from '@/extension/text/textInteractions'
import { getFieldContext, setFieldContextProvider } from '@/extension/text/textFields'
import { openLink } from '@/extension/text/textLinks'
import { setTextCommandRunner, type TextCommand } from '@/extension/text/textCommands'
import { subscribeTextEvents } from '@/extension/text/textEvents'
import type {
  AutoFitMode, BulletStyle, DateFieldFormat, FieldType, ListType, NumberStyle, ParagraphAlign, ParagraphStyle, VerticalAlign,
} from '@/extension/text/richTextTypes'

/** Bumped by Ctrl+K so the open link editor (toolbar or panel) can show itself */
const linkRequest = ref(0)

/**
 * Formatting state and commands for the selected text box. Inside a text box
 * being edited they follow the selection; otherwise they cover the whole box.
 */
export default function useRichText() {
  const mainStore = useMainStore()
  const templatesStore = useTemplatesStore()
  const { canvasObject } = storeToRefs(mainStore)
  const { addHistorySnapshot } = useHistorySnapshot()

  // Fabric objects aren't reactive: canvas events bump this to re-read them.
  // Subscribed through textEvents, since the canvas is created after this mounts.
  const version = ref(0)
  const bump = () => { version.value++ }
  const unsubscribe = subscribeTextEvents((kind) => {
    if (kind === 'change') bump()
  })
  onUnmounted(unsubscribe)

  const activeObject = computed<FabricObject | null>(() => {
    void version.value
    // The store keeps a reactive proxy; commands and identity checks need the object itself
    return (toRaw(canvasObject.value) as FabricObject | undefined) ?? null
  })
  const textbox = computed<Textbox | null>(() => (isRichTextbox(activeObject.value) ? activeObject.value : null))
  const isVertical = computed(() => activeObject.value instanceof VerticalText)
  const state = computed(() => {
    void version.value
    return textbox.value ? commands.readFormattingState(textbox.value) : null
  })

  /**
   * Runs a command on the selected text box, then records it: straight away
   * when the box isn't being edited, when editing ends otherwise.
   */
  const run = (fn: (tb: Textbox) => void, { refocus = true } = {}) => {
    const tb = textbox.value
    if (!tb) return
    fn(tb)
    tb.canvas?.requestRenderAll()
    if (tb.isEditing) {
      tb.canvas?.fire('text:changed', { target: tb } as any)
      // Buttons take focus from the hidden textarea that receives typing
      if (refocus) {
        tb.hiddenTextarea?.focus({ preventScroll: true })
        tb.initDelayedCursor(true)
      }
    } else {
      addHistorySnapshot()
    }
    bump()
  }

  /** Waits until the font face for a weight/style is ready, so text doesn't reflow twice */
  const loadFace = async (family: string, weight: string, italic: boolean) => {
    const base = weight === '400' ? 'regular' : weight
    mainStore.ensureFontLoaded(family, italic ? (base === 'regular' ? 'italic' : `${base}italic`) : base)
    try {
      await document.fonts?.load(`${italic ? 'italic' : 'normal'} ${weight} 16px "${family}"`)
    } catch {
      // Falls back to a synthesized face
    }
  }

  const setFontWeight = async (weight: string) => {
    const tb = textbox.value
    if (!tb) return
    await loadFace(state.value?.fontFamily ?? tb.fontFamily, weight, !!state.value?.italic)
    if (textbox.value !== tb) return
    run((t) => commands.applyCharStyle(t, { fontWeight: weight }))
  }

  const toggleBold = () => setFontWeight(state.value?.bold ? '400' : '700')

  const toggleItalic = async () => {
    const tb = textbox.value
    if (!tb) return
    const italic = !state.value?.italic
    await loadFace(state.value?.fontFamily ?? tb.fontFamily, state.value?.fontWeight ?? '400', italic)
    if (textbox.value !== tb) return
    run((t) => commands.applyCharStyle(t, { fontStyle: italic ? 'italic' : 'normal' }))
  }

  const setFontFamily = (fontFamily: string) => run((tb) => commands.applyCharStyle(tb, { fontFamily }), { refocus: false })
  const setFontSize = (fontSize: number) => {
    if (!(fontSize > 0)) return
    run((tb) => commands.applyCharStyle(tb, { fontSize }), { refocus: false })
  }
  const setColor = (fill: string) => run((tb) => {
    // `color` is what the rest of the editor reads as the text colour
    if (commands.applyCharStyle(tb, { fill }) === 'whole') tb.set('color' as any, fill)
  }, { refocus: false })
  const setHighlight = (color: string) => run((tb) => commands.applyCharStyle(tb, { textBackgroundColor: color || undefined }), { refocus: false })

  const toggleUnderline = () => run((tb) => commands.toggleCharStyle(tb, 'underline'))
  const toggleStrikethrough = () => run((tb) => commands.toggleCharStyle(tb, 'linethrough'))
  const toggleOverline = () => run((tb) => commands.toggleCharStyle(tb, 'overline'))
  const toggleScript = (kind: 'super' | 'sub') => run((tb) => commands.toggleScript(tb, kind))
  const clearFormatting = () => run((tb) => commands.clearFormatting(tb))
  const changeCase = (mode: commands.TextCase) => run((tb) => commands.changeCase(tb, mode))

  const setAlign = (align: ParagraphAlign) => run((tb) => commands.setAlignment(tb, align))
  const toggleList = (type: ListType, style?: BulletStyle | NumberStyle) => run((tb) => commands.toggleList(tb, type, style))
  const indent = (direction: 1 | -1) => run((tb) => commands.changeIndent(tb, direction))
  const setParagraph = (patch: Partial<ParagraphStyle>) => run((tb) => commands.setParagraphFormat(tb, patch), { refocus: false })
  const setLineSpacing = (lineSpacing: number) => run((tb) => {
    if (tb.isEditing) {
      commands.setParagraphFormat(tb, { lineSpacing })
    } else {
      // The whole box: its own line height, without per-paragraph overrides
      tb.set('lineHeight', lineSpacing)
      commands.setParagraphFormat(tb, { lineSpacing: undefined })
    }
  }, { refocus: false })

  const setFrame = (patch: Partial<Pick<Textbox, 'columns' | 'columnGap' | 'autoFit' | 'fixedHeight' | 'verticalAlign'>>) =>
    run((tb) => {
      tb.set(patch as any)
      tb.setCoords()
    }, { refocus: false })
  const setColumns = (columns: number) => setFrame({ columns })
  const setColumnGap = (columnGap: number) => setFrame({ columnGap })
  const setVerticalAlign = (verticalAlign: VerticalAlign) => setFrame({ verticalAlign })
  const setAutoFit = (autoFit: AutoFitMode) => {
    const tb = textbox.value
    if (!tb) return
    // A box that starts keeping its height keeps the one it has now
    setFrame(autoFit === 'grow' ? { autoFit, fixedHeight: null } : { autoFit, fixedHeight: tb.fixedHeight || tb.height })
  }

  const insertField = (type: FieldType, format?: DateFieldFormat) => {
    const context = getFieldContext()
    if (!context) return
    run((tb) => commands.insertField(tb, type, context, format))
  }

  const applyLink = (url: string) => run((tb) => commands.applyLink(tb, url))
  const removeLink = () => run((tb) => commands.removeLink(tb))
  const openCurrentLink = () => {
    if (state.value?.link) openLink(state.value.link)
  }

  /** Swaps the text box for vertical text (or back), keeping its text and styling */
  const setVertical = (vertical: boolean) => {
    const [canvas] = useCanvas()
    const current = activeObject.value as any
    if (!canvas || !current || vertical === isVertical.value) return
    if (current.isEditing) current.exitEditing()
    const { type: _type, ...options } = current.toObject(propertiesToInclude as any[])
    options.id = nanoid(10)
    // Saved styles are ranges; only fromObject converts them, constructors expect per-character styles
    options.styles = util.stylesFromArray(options.styles ?? [], options.text)
    const next = vertical
      ? new VerticalText(options.text, options)
      // Vertical text is as tall as its lines are long: that becomes the wrapping width
      : new Textbox(options.text, { ...options, width: Math.max(current.height || 0, current.fontSize * 4) })
    const index = canvas.getObjects().indexOf(current)
    templatesStore.deleteElement(current)
    canvas.insertAt(Math.max(0, index), next)
    templatesStore.addElement(next)
    canvas.setActiveObject(next)
    canvas.requestRenderAll()
    bump()
  }

  const runCommand = (command: TextCommand) => {
    switch (command) {
      case 'bold': return void toggleBold()
      case 'italic': return void toggleItalic()
      case 'underline': return toggleUnderline()
      case 'strikethrough': return toggleStrikethrough()
      case 'superscript': return toggleScript('super')
      case 'subscript': return toggleScript('sub')
      case 'clearFormatting': return clearFormatting()
      case 'bulletList': return toggleList('bullet')
      case 'numberList': return toggleList('number')
      case 'alignLeft': return setAlign('left')
      case 'alignCenter': return setAlign('center')
      case 'alignRight': return setAlign('right')
      case 'alignJustify': return setAlign('justify')
      case 'link': linkRequest.value++
    }
  }

  return {
    version,
    activeObject,
    textbox,
    isVertical,
    state,
    linkRequest,
    setFontWeight,
    toggleBold,
    toggleItalic,
    toggleUnderline,
    toggleStrikethrough,
    toggleOverline,
    toggleScript,
    setFontFamily,
    setFontSize,
    setColor,
    setHighlight,
    clearFormatting,
    changeCase,
    setAlign,
    toggleList,
    indent,
    setParagraph,
    setLineSpacing,
    setColumns,
    setColumnGap,
    setAutoFit,
    setVerticalAlign,
    setVertical,
    insertField,
    applyLink,
    removeLink,
    openCurrentLink,
    runCommand,
  }
}

/**
 * Editor-wide wiring, mounted once: where fields get their page and project,
 * refreshing fields when pages change, and keyboard formatting shortcuts.
 */
export function useRichTextSetup() {
  const templatesStore = useTemplatesStore()
  const { templates, templateIndex } = storeToRefs(templatesStore)
  const route = useRoute()
  const { getProject } = useProjects()
  const rich = useRichText()

  const projectTitle = () => {
    const id = route.query.project
    const saved = typeof id === 'string' ? getProject(id)?.name : undefined
    return saved || (typeof route.query.name === 'string' ? route.query.name : '') || 'Untitled Project'
  }

  setFieldContextProvider(() => ({
    pageNumber: templateIndex.value + 1,
    pageCount: templates.value.length,
    title: projectTitle(),
  }))
  setTextCommandRunner((command, textbox) => {
    if (!isRichTextbox(textbox)) return false
    rich.runCommand(command)
    return true
  })

  // Page numbers and counts change when pages are added, removed or moved
  watch([templateIndex, () => templates.value.length], () => {
    const [canvas] = useCanvas()
    if (canvas) refreshCanvasFields(canvas)
  })

  onUnmounted(() => {
    setFieldContextProvider(null)
    setTextCommandRunner(null)
  })
}
