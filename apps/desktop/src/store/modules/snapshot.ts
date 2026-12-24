import { defineStore, getActivePinia } from "pinia"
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
  documentToJSON,
  documentToTemplates,
  type DocumentState,
  type PageState,
} from "@/utils/history/documentState"
import { HistoryStack, type HistoryStep } from "@/utils/history/historyStack"
import { documentFingerprint, fingerprint, forgetHistory, loadHistory, saveHistory } from "@/utils/history/historyPersistence"
import { isAutosaveOn, onAutosaveChange, saveProjectPages } from "@/utils/projectStorage"
import { getTemplateArtboardSize } from "@/utils/projectImport"
import { runWhenIdle } from "@/utils/async"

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
 *
 * Autosave rides on the same reading: once a changed document is recorded,
 * it's written to the saved project when the browser is next idle, from the
 * JSON the history already holds (see documentToJSON). Nothing is serialized
 * twice, and the write never runs during a drag or a text edit.
 */

/** Quiet time after the last input before the document is read */
const CAPTURE_DELAY = 300
/** Re-check interval while a drag, text edit or crop is still in progress */
const BUSY_RETRY = 1000
/** Retry while the canvas is still loading a page */
const LOADING_RETRY = 150
const PERSIST_DELAY = 1000
/** Longest an autosave waits for the browser to be idle */
const AUTOSAVE_TIMEOUT = 2000

// History data is large and changes often; it lives outside the reactive state.
let stack = new HistoryStack()
let active = false
let projectId: string | null = null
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

/** What storage holds of a project */
interface SavedCopy {
  /** The document as last written (by autosave or a save) */
  state?: DocumentState
  /** fingerprint() of what was written */
  fingerprint: string
  /** Writes on their way to storage; until they land, what it holds is unknown */
  writing: number
}

/** A save on its way to storage, with everything needed to record that it landed */
export interface PendingSave {
  copy: SavedCopy
  history: HistoryStack
  state: DocumentState | undefined
  fingerprint: string
}

const emptyCopy = (): SavedCopy => ({ fingerprint: "", writing: 0 })

// The open project's. Replaced when another opens, so a write that lands after
// its project closed only touches that project's own copy.
let saved = emptyCopy()
// Closing the last project: its final write, then its history
let closing: Promise<void> = Promise.resolve()
// Just opened: until the user acts, follow-up changes are part of what was
// loaded (it's already saved), not edits to save
let loading = false
let autosaveTask: { dispose(): void } | null = null
let autosaveRetry: ReturnType<typeof setTimeout> | undefined
// The last write failed (storage full ...); cleared by the next successful one
let saveFailed = false
// Text is being typed: a change that's real but not yet recorded
let typing = false
// When this session last wrote the open project
let savedAt: number | null = null

/**
 * Where the open project stands against what is stored:
 *   none     no project open
 *   saved    everything is written
 *   pending  changes not written yet (autosave is off, or it waits for a drag or text edit to end)
 *   saving   changes recorded, the write is queued or under way
 *   failed   the last write didn't go through
 */
export type SaveStatus = 'none' | 'saved' | 'pending' | 'saving' | 'failed'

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
    savedFingerprint: saved.fingerprint,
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

const cancelAutosave = () => {
  autosaveTask?.dispose()
  autosaveTask = null
  clearTimeout(autosaveRetry)
  autosaveRetry = undefined
}

const currentSaveStatus = (): SaveStatus => {
  if (!active || !projectId) return 'none'
  if (saveFailed) return 'failed'
  if (autosaveTask || saved.writing) return 'saving'
  return typing || (!!stack.current && stack.current !== saved.state) ? 'pending' : 'saved'
}

/** Publish the save status; the store only changes (and so only re-renders the indicator) when it differs */
const syncSaveStatus = () => {
  if (!getActivePinia()) return
  const store = useSnapshotStore()
  const status = currentSaveStatus()
  if (store.saveStatus !== status) store.saveStatus = status
  if (store.savedAt !== savedAt) store.savedAt = savedAt
  const autosave = isAutosaveOn()
  if (store.autosave !== autosave) store.autosave = autosave
}

/** The size the Projects page lists: the page in view's artboard (as updateProject derives it) */
const listedSize = (state: DocumentState) => {
  const page = state.pages[useTemplatesStore().templateIndex] ?? state.pages[0]
  const workspace = page?.objects.find((json) => json.includes('"WorkSpaceDrawType"'))
  return getTemplateArtboardSize({ ...(page ? JSON.parse(page.meta) : {}), objects: workspace ? [JSON.parse(workspace)] : [] })
}

const startSave = (state: DocumentState | undefined, fingerprint: string): PendingSave => {
  cancelAutosave()
  saved.writing++
  saveFailed = false
  syncSaveStatus()
  return { copy: saved, history: stack, state, fingerprint }
}

/**
 * Record how a save went. The document may have changed while it was being
 * written, or its project may have closed.
 */
const finishSave = ({ copy, history, state, fingerprint }: PendingSave, written: boolean) => {
  copy.writing--
  if (written) {
    copy.state = state
    copy.fingerprint = fingerprint
    // The history now resumes from here when the project is reopened
    history.markSaved(state)
  }
  // Closed meanwhile: closeProject() stores its history
  if (copy !== saved || !active) return
  if (written) {
    saveFailed = false
    savedAt = Date.now()
    schedulePersist()
  } else {
    saveFailed = stack.current === state
  }
  // Pick up what changed meanwhile. After a failure, a retry waits for a change.
  if (!saveFailed) scheduleAutosave()
  syncSaveStatus()
}

/** Whether storage already holds this document */
const isStored = (state: DocumentState) => {
  if (saved.writing || !saved.state) return false
  if (saved.state !== state) {
    if (!documentEquals(saved.state, state)) return false
    saved.state = state
    stack.markSaved(state)
  }
  return true
}

/**
 * Write the recorded document to the saved project, if it changed since the
 * last save. False if it couldn't be written (the save status then says so).
 * What to write is settled before this returns, so the canvas can go away.
 */
const autosaveNow = async (): Promise<boolean> => {
  cancelAutosave()
  const state = stack.current
  if (!active || !projectId || !state || isStored(state)) {
    saveFailed = false
    syncSaveStatus()
    return true
  }
  const save = startSave(state, documentFingerprint(state))
  let written = false
  try {
    written = await saveProjectPages(projectId, documentToJSON(state), { ...listedSize(state), modified: Date.now() })
  } catch (error) {
    console.error('Autosave failed:', error)
  }
  finishSave(save, written)
  return written
}

const scheduleAutosave = () => {
  // While a save is being written, finishSave() schedules the next one
  if (autosaveTask || autosaveRetry !== undefined || saved.writing || !active || !projectId || !isAutosaveOn()) return
  if (!stack.current || stack.current === saved.state) return
  autosaveTask = runWhenIdle(() => {
    autosaveTask = null
    const [canvas] = useCanvas()
    if (pointerDown || (canvas && isMidEdit(canvas))) {
      // Mid-interaction: write once it's over
      autosaveRetry = setTimeout(() => {
        autosaveRetry = undefined
        scheduleAutosave()
      }, BUSY_RETRY)
      syncSaveStatus()
      return
    }
    void autosaveNow()
  }, AUTOSAVE_TIMEOUT)
  syncSaveStatus()
}

// Turning autosave on writes what's pending; off, nothing waits to be written
onAutosaveChange(() => {
  if (isAutosaveOn()) scheduleAutosave()
  else cancelAutosave()
  syncSaveStatus()
})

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
  typing = false
  if (stack.current && documentEquals(stack.current, state)) {
    // After a failed write, a retry waits for a change (or the indicator's click)
    if (!saveFailed) scheduleAutosave()
    syncSaveStatus()
    return true
  }
  if (settling) stack.replaceCurrent(state)
  else stack.push(state)
  if (loading) saved.state = stack.current
  // A new change: the write is tried again
  saveFailed = false
  syncCounters()
  schedulePersist()
  scheduleAutosave()
  syncSaveStatus()
  return true
}

// Templates store actions that never change the document
const readOnlyTemplateActions = new Set(['whenRendered', 'isGlobalObject', 'syncCanvasToTemplate', 'setRenderedTemplate'])

const endSettling = () => {
  if (!settling) return
  // Fold pending follow-up changes into the shown state before the user's own edit begins
  capture(true)
  settling = false
  loading = false
}

const attach = (canvas: FabricCanvas) => {
  detachListeners?.()
  const schedule = () => scheduleCapture()
  const canvasEvents: Record<string, () => void> = {
    'object:added': schedule,
    'object:removed': schedule,
    'object:modified': schedule,
    'text:changed': () => {
      if (!typing) {
        typing = true
        syncSaveStatus()
      }
      scheduleCapture()
    },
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
  saveStatus: SaveStatus
  /** When this session last wrote the open project (null: not yet) */
  savedAt: number | null
  /** The autosave setting, mirrored here so the UI follows it */
  autosave: boolean
}

export const useSnapshotStore = defineStore('snapshot', {
  state: (): ScreenState => ({
    snapshotCursor: -1, // Position of the current document state in the history
    snapshotLength: 0, // Number of recorded states
    processing: false,
    saveStatus: 'none',
    savedAt: null,
    autosave: true,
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
      saved = { state: stack.current, fingerprint: fingerprintOfSaved, writing: 0 }
      active = true
      settling = true
      loading = true
      saveFailed = false
      typing = false
      savedAt = null
      pointerDown = false
      attach(canvas)
      syncCounters()
      schedulePersist()
      syncSaveStatus()
    },

    /**
     * Stop recording, after storing the last changes. Reads the canvas right
     * away, so it can be disposed after. Resolves once everything is stored.
     */
    closeProject(): Promise<void> {
      openRequest++
      if (!active) return closing
      capture(true)
      cancelCapture()
      // Nothing waits for idle time once the project closes
      const written = isAutosaveOn() ? autosaveNow() : Promise.resolve(true)
      cancelAutosave()
      clearTimeout(persistTimer)
      const id = projectId
      const history = stack
      const copy = saved
      detachListeners?.()
      detachListeners = null
      active = false
      projectId = null
      settling = false
      loading = false
      saveFailed = false
      typing = false
      savedAt = null
      stack = new HistoryStack()
      saved = emptyCopy()
      syncCounters()
      syncSaveStatus()
      if (!id) return closing
      closing = written
        // After the write: the history says which of its steps the project was saved at
        .then(() => saveHistory(id, {
          entries: history.entries,
          cursor: history.cursor,
          savedCursor: history.savedCursor,
          savedFingerprint: copy.fingerprint,
        }))
        .finally(() => {
          if (id !== projectId) forgetHistory(id)
        })
      return closing
    },

    /**
     * A full save of the project is about to write `canvasData`, just read from
     * the canvas. Pass the result to endSave() once the write is over.
     * Null if that project isn't being recorded.
     */
    beginSave(id: string, canvasData: Template[]): PendingSave | null {
      if (!active || id !== projectId) return null
      capture(true)
      return startSave(stack.current, fingerprint(canvasData))
    },

    /** The save beginSave() announced was written, or didn't go through (storage full ...) */
    async endSave(save: PendingSave | null, written: boolean) {
      if (!save) return
      finishSave(save, written)
      if (written && save.copy === saved) await persistNow()
    },

    /**
     * Write the open project now, whatever the autosave setting (the
     * indicator's click): this is also how a failed save is tried again.
     * False if it still couldn't be written.
     */
    async saveNow(): Promise<boolean> {
      if (!active || !projectId) return false
      capture(true)
      return autosaveNow()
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
        scheduleAutosave()
        syncSaveStatus()
      })
    },
  }
})
