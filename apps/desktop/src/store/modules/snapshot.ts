import { defineStore } from "pinia"
import { toRaw } from "vue"
import { ActiveSelection, util, type FabricObject } from "fabric"
import { useTemplatesStore } from "@/store"
import useCanvas from "@/views/Canvas/useCanvas"
import useCommon from "@/views/Canvas/useCommon"
import { WorkSpaceThumbType } from "@/configs/canvas"
import type { Template } from "@/types/canvas"
import type { FabricCanvas } from "@/app/fabricCanvas"
import { serializeProjectTemplates } from "@/utils/serializeProject"
import { exitCropMode } from "@/extension/mixins/cropping.mixin"
import {
  buildDocumentState,
  documentEquals,
  documentToTemplates,
  type DocumentState,
  type PageState,
} from "@/utils/history/documentState"
import { HistoryStack, type HistoryStep } from "@/utils/history/historyStack"
import { fingerprint, forgetHistory, loadHistory, saveHistory } from "@/utils/history/historyPersistence"

/**
 * Undo / redo for the open project.
 *
 * Nothing has to report what it changed: after any user input or canvas
 * change the whole document is read (as a save would write it) and compared
 * with the last recorded state, so every edit — from any panel, tool, menu or
 * shortcut — becomes an undo step. Continuous edits (drags, sliders, typing
 * in a text box) are recorded once they finish.
 *
 * The history is stored per project in IndexedDB and picked up again when the
 * project is reopened, also after the app was closed.
 */

/** Quiet time after the last input before the document is read */
const CAPTURE_DELAY = 300
/** Re-check interval while a drag, text edit or crop is still in progress */
const BUSY_RETRY = 1000
/** Retry while the canvas is still loading a page */
const LOADING_RETRY = 150
const PERSIST_DELAY = 1000

// History data is large and changes often; it lives outside the reactive state.
let stack = new HistoryStack()
let active = false
let projectId: string | null = null
let savedFingerprint = ""
let captureTimer: ReturnType<typeof setTimeout> | undefined
let persistTimer: ReturnType<typeof setTimeout> | undefined
let detachListeners: (() => void) | null = null
let openRequest = 0
let pointerDown = false
let restoring = false
// After loading or restoring, follow-up changes (text measured once fonts
// are ready, ...) belong to the state just shown, until the user acts.
let settling = false
let operations: Promise<void> = Promise.resolve()

const isMidEdit = (canvas: FabricCanvas) => {
  const busy = (object: any) => !!(object?.isEditing || object?.isCropping)
  return busy(canvas.getActiveObject()) || canvas.getObjects().some(busy)
}

const syncCounters = () => {
  const snapshotStore = useSnapshotStore()
  snapshotStore.setSnapshotCursor(stack.cursor)
  snapshotStore.setSnapshotLength(stack.entries.length)
}

const persistNow = (): Promise<void> => {
  clearTimeout(persistTimer)
  if (!active || !projectId) return Promise.resolve()
  return saveHistory(projectId, {
    entries: stack.entries,
    cursor: stack.cursor,
    savedCursor: stack.savedCursor,
    savedFingerprint,
  })
}

const schedulePersist = () => {
  clearTimeout(persistTimer)
  if (projectId) persistTimer = setTimeout(persistNow, PERSIST_DELAY)
}

const scheduleCapture = (delay = CAPTURE_DELAY) => {
  if (!active) return
  clearTimeout(captureTimer)
  captureTimer = setTimeout(() => capture(), delay)
}

const cancelCapture = () => {
  clearTimeout(captureTimer)
  captureTimer = undefined
}

const readDocument = (canvas: FabricCanvas, previous?: DocumentState) => {
  const templatesStore = useTemplatesStore()
  const { templateIndex } = templatesStore
  const templates = serializeProjectTemplates(canvas, toRaw(templatesStore.templates), templateIndex)
  return buildDocumentState(templates, templateIndex, previous)
}

/**
 * Record the document if it changed since the last step. `force` reads it
 * even mid-drag or mid-edit. Returns false when the canvas could not be read
 * because a page is still loading onto it.
 */
const capture = (force = false): boolean => {
  cancelCapture()
  if (!active || restoring) return true
  const [canvas] = useCanvas()
  if (!canvas || !useTemplatesStore().isCanvasCurrent) {
    scheduleCapture(LOADING_RETRY)
    return false
  }
  if (!force && (pointerDown || isMidEdit(canvas))) {
    // Recorded when it ends; the retry covers endings that fire no event
    scheduleCapture(BUSY_RETRY)
    return true
  }
  const state = readDocument(canvas, stack.current)
  if (stack.current && documentEquals(stack.current, state)) return true
  if (settling) stack.replaceCurrent(state)
  else stack.push(state)
  syncCounters()
  schedulePersist()
  return true
}

// Templates store actions that never change the document
const readOnlyTemplateActions = new Set(['whenRendered', 'isGlobalObject', 'syncCanvasToTemplate', 'setRenderedTemplate'])

const endSettling = () => {
  if (!settling) return
  // Fold pending follow-up changes into the shown state before the user's own edit begins
  capture(true)
  settling = false
}

const attach = (canvas: FabricCanvas) => {
  detachListeners?.()
  const schedule = () => scheduleCapture()
  const canvasEvents: Record<string, () => void> = {
    'object:added': schedule,
    'object:removed': schedule,
    'object:modified': schedule,
    'text:changed': schedule,
    'text:editing:exited': schedule,
    'path:created': schedule,
  }
  canvas.on(canvasEvents as any)

  const onPointerDown = () => {
    endSettling()
    // A new interaction starts, so the previous one is complete. Recording it
    // now also enables the Undo button before it is clicked.
    if (captureTimer !== undefined) capture()
    pointerDown = true
  }
  const onPointerUp = () => {
    pointerDown = false
    schedule()
  }
  const onPointerMove = (e: PointerEvent) => {
    // A release outside the window is never reported
    if (pointerDown && e.buttons === 0) onPointerUp()
  }
  const onBlur = () => {
    pointerDown = false
  }
  const windowEvents: [string, EventListener][] = [
    ['pointerdown', onPointerDown],
    ['pointerup', onPointerUp],
    ['pointercancel', onPointerUp],
    ['pointermove', onPointerMove as EventListener],
    ['keydown', endSettling],
    ['keyup', schedule],
    ['input', schedule],
    ['change', schedule],
    ['drop', schedule],
    ['paste', schedule],
    ['cut', schedule],
  ]
  // Capture phase: dialogs and inputs that stop propagation still count
  windowEvents.forEach(([type, listener]) => window.addEventListener(type, listener, true))
  window.addEventListener('blur', onBlur)
  // Page-level edits (add / delete / reorder pages, size, background...) go through the templates store
  const stopActions = useTemplatesStore().$onAction(({ name, after }) => {
    if (!readOnlyTemplateActions.has(name)) after(schedule)
  })

  detachListeners = () => {
    canvas.off(canvasEvents as any)
    windowEvents.forEach(([type, listener]) => window.removeEventListener(type, listener, true))
    window.removeEventListener('blur', onBlur)
    stopActions()
  }
}

/** Commit an open text edit or crop, so it is recorded before undo / redo */
const finishEditing = (canvas: FabricCanvas) => {
  const object = canvas.getActiveObject() as any
  if (object?.isEditing) object.exitEditing()
  if (object?.isCropping) exitCropMode(object)
}

const pageGeometry = (page: PageState) => {
  const { width, height, zoom, clip } = JSON.parse(page.meta)
  return JSON.stringify([width, height, zoom, clip])
}

/**
 * Bring the canvas from `shown` to `target` (the same page) by replacing only
 * the objects that differ. Unchanged objects keep their instances, so there
 * is no reload and nothing re-fits the view. Returns false if the canvas does
 * not line up with `shown`; the caller then reloads the page instead.
 */
const reconcileCanvas = async (canvas: FabricCanvas, shown: PageState, target: PageState): Promise<boolean> => {
  const live = canvas.getObjects().filter((object) => !object.excludeFromExport)
  if (live.length !== shown.objects.length) return false

  const unused = new Map<string, FabricObject[]>()
  live.forEach((object, index) => {
    const json = shown.objects[index]
    const list = unused.get(json)
    if (list) list.push(object)
    else unused.set(json, [object])
  })
  const reused = target.objects.map((json) => unused.get(json)?.shift())
  const missing = target.objects.filter((_, index) => !reused[index]).map((json) => JSON.parse(json))
  const created = await util.enlivenObjects<FabricObject>(missing)
  let next = 0
  const objects = reused.map((object) => object ?? created[next++])

  const keep = new Set(objects)
  const { renderOnAddRemove } = canvas
  canvas.renderOnAddRemove = false
  try {
    // Workspace overlays are re-added on top by initCommon()
    canvas.remove(...canvas.getObjects().filter((object) =>
      WorkSpaceThumbType.includes(object.id) || (!object.excludeFromExport && !keep.has(object))))
    objects.forEach((object, index) => {
      if (object.canvas === canvas) canvas.moveObjectTo(object, index)
      else canvas.insertAt(index, object)
    })
  } finally {
    canvas.renderOnAddRemove = renderOnAddRemove
  }
  useCommon().initCommon()
  return true
}

const reselect = (canvas: FabricCanvas, ids: string[]) => {
  if (!ids.length) return
  const objects = canvas.getObjects().filter((object) => ids.includes(object.id) && object.selectable && object.visible)
  if (objects.length === 1) canvas.setActiveObject(objects[0])
  else if (objects.length > 1) canvas.setActiveObject(new ActiveSelection(objects, { canvas }))
}

const restore = async (canvas: FabricCanvas, leaving: DocumentState, step: HistoryStep) => {
  const templatesStore = useTemplatesStore()
  const { state } = step
  const pageIndexOf = (id?: string) => state.pages.findIndex((page) => page.id === id)
  let pageIndex = pageIndexOf(step.pageId)
  if (pageIndex < 0) pageIndex = pageIndexOf(templatesStore.currentTemplate?.id)
  if (pageIndex < 0) pageIndex = Math.min(templatesStore.templateIndex, state.pages.length - 1)

  const selected = canvas.getActiveObjects().map((object) => object.id)
  const shown = leaving.pages.find((page) => page.id === templatesStore.renderedTemplateId)
  const target = state.pages[pageIndex]

  restoring = true
  try {
    canvas.discardActiveObject()
    templatesStore.restoreTemplates(documentToTemplates(state), pageIndex)
    let reconciled = false
    if (shown && shown.id === target.id && pageGeometry(shown) === pageGeometry(target)) {
      reconciled = await reconcileCanvas(canvas, shown, target).catch((error) => {
        console.warn('Undo could not update the page in place, reloading it:', error)
        return false
      })
    }
    if (!reconciled) await templatesStore.renderTemplate()
    reselect(canvas, selected)
    canvas.requestRenderAll()
  } finally {
    restoring = false
  }
  settling = true
  capture(true)
}

const enqueue = (operation: () => Promise<void>) => {
  const next = operations.then(operation, operation)
  operations = next.catch((error) => console.error('Undo / redo failed:', error))
  return operations
}

const step = (direction: 'undo' | 'redo') => enqueue(async () => {
  const [canvas] = useCanvas()
  if (!active || !canvas) return
  finishEditing(canvas)
  await useTemplatesStore().whenRendered()
  // Record what is pending first, so undo reverts the latest change
  if (!capture(true)) return
  const leaving = stack.current
  const target = direction === 'undo' ? stack.undo() : stack.redo()
  if (!leaving || !target) return
  syncCounters()
  await restore(canvas, leaving, target)
  schedulePersist()
})

export interface ScreenState {
  snapshotCursor: number
  snapshotLength: number
  processing: boolean
}

export const useSnapshotStore = defineStore('snapshot', {
  state: (): ScreenState => ({
    snapshotCursor: -1, // Position of the current document state in the history
    snapshotLength: 0, // Number of recorded states
    processing: false,
  }),

  getters: {
    canUndo(state) {
      return state.snapshotCursor > 0
    },
    canRedo(state) {
      return state.snapshotCursor >= 0 && state.snapshotCursor < state.snapshotLength - 1
    },
  },

  actions: {
    setSnapshotCursor(cursor: number) {
      this.snapshotCursor = cursor
    },
    setSnapshotLength(length: number) {
      this.snapshotLength = length
    },
    setProcessing(status: boolean) {
      this.processing = status
    },

    /**
     * Start recording the project now shown on the canvas, resuming its
     * persisted history. `savedData` is the project data as stored, used to
     * tell whether that history still matches it. Without a project id the
     * history is kept in memory only.
     */
    async openProject(id: string | null, savedData?: Template[]) {
      await this.closeProject()
      const request = ++openRequest
      const templatesStore = useTemplatesStore()
      await templatesStore.whenRendered()
      const persisted = id ? await loadHistory(id) : null
      const [canvas] = useCanvas()
      if (request !== openRequest || !canvas || !templatesStore.isCanvasCurrent) return

      const fingerprintOfSaved = savedData ? fingerprint(savedData) : ''
      stack = new HistoryStack()
      if (persisted?.entries.length && persisted.savedFingerprint === fingerprintOfSaved && persisted.entries[persisted.savedCursor]) {
        // The project is as its history last saved it. Steps after that
        // (undone ones, or edits that were never saved) stay redoable.
        const entries = persisted.entries.slice()
        entries[persisted.savedCursor] = readDocument(canvas, entries[persisted.savedCursor])
        stack.load(entries, persisted.savedCursor, persisted.savedCursor)
      } else if (persisted?.entries.length) {
        // Saved without this history seeing it: keep the earlier steps and add the project as it is now
        const entries = persisted.entries.slice(0, Math.max(0, persisted.cursor) + 1)
        const latest = entries[entries.length - 1]
        const opened = readDocument(canvas, latest)
        if (documentEquals(latest, opened)) entries[entries.length - 1] = opened
        else entries.push(opened)
        stack.load(entries, entries.length - 1, entries.length - 1)
      } else {
        stack.reset(readDocument(canvas))
      }

      projectId = id
      savedFingerprint = fingerprintOfSaved
      active = true
      settling = true
      pointerDown = false
      attach(canvas)
      syncCounters()
      schedulePersist()
    },

    /** Stop recording, after storing the last changes. Reads the canvas right away, so it can be disposed after. */
    closeProject(): Promise<void> {
      openRequest++
      if (!active) return Promise.resolve()
      capture(true)
      cancelCapture()
      const closedId = projectId
      const done = persistNow()
      detachListeners?.()
      detachListeners = null
      active = false
      projectId = null
      settling = false
      stack = new HistoryStack()
      syncCounters()
      return done.finally(() => {
        if (closedId && closedId !== projectId) forgetHistory(closedId)
      })
    },

    /** The project was just saved with `canvasData`; remember which step that is */
    async markSaved(id: string, canvasData: Template[]) {
      if (!active || id !== projectId) return
      capture(true)
      stack.markSaved()
      savedFingerprint = fingerprint(canvasData)
      await persistNow()
    },

    /** Something changed the document; record it once things settle */
    addSnapshot() {
      scheduleCapture()
    },

    unDo() {
      return step('undo')
    },

    reDo() {
      return step('redo')
    },

    /** Forget the steps so far; the document as it is becomes the oldest state */
    clear() {
      return enqueue(async () => {
        const [canvas] = useCanvas()
        if (!active || !canvas || !useTemplatesStore().isCanvasCurrent) return
        stack.reset(readDocument(canvas, stack.current))
        syncCounters()
        schedulePersist()
      })
    },
  }
})
