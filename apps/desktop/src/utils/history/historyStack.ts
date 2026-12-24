import { documentsSize, type DocumentState } from './documentState'

export interface HistoryStep {
  state: DocumentState
  /** Page the reverted / reapplied change was made on */
  pageId: string
}

export interface HistoryLimits {
  /** Most states kept, the current one included */
  maxEntries: number
  /** Most characters of distinct page / object JSON kept across all states */
  maxSize: number
}

export const DefaultHistoryLimits: HistoryLimits = {
  maxEntries: 100,
  maxSize: 150_000_000,
}

/**
 * The recorded document states and the position in them. entries[cursor] is
 * the document as it is now; earlier entries can be undone to, later ones
 * redone to.
 */
export class HistoryStack {
  entries: DocumentState[] = []
  cursor = -1
  /** Entry that matches the last project save, or -1 once it has been dropped */
  savedCursor = -1

  constructor(private readonly limits: HistoryLimits = DefaultHistoryLimits) {}

  get current(): DocumentState | undefined {
    return this.entries[this.cursor]
  }

  get canUndo() {
    return this.cursor > 0
  }

  get canRedo() {
    return this.cursor >= 0 && this.cursor < this.entries.length - 1
  }

  /** Start over from one state, e.g. a freshly opened project */
  reset(state: DocumentState) {
    this.entries = [state]
    this.cursor = 0
    this.savedCursor = 0
  }

  /** Take over a persisted history */
  load(entries: DocumentState[], cursor: number, savedCursor: number) {
    this.entries = entries
    this.cursor = Math.max(0, Math.min(cursor, entries.length - 1))
    this.savedCursor = savedCursor >= 0 && savedCursor < entries.length ? savedCursor : -1
    this.trim()
  }

  /** Record a new state after the current one. Anything that could be redone is dropped. */
  push(state: DocumentState) {
    this.entries.splice(this.cursor + 1)
    if (this.savedCursor > this.cursor) this.savedCursor = -1
    this.entries.push(state)
    this.cursor = this.entries.length - 1
    this.trim()
  }

  /** Fold follow-up changes (fonts measured, images settled) into the current state */
  replaceCurrent(state: DocumentState) {
    if (this.cursor < 0) {
      this.reset(state)
      return
    }
    this.entries[this.cursor] = state
  }

  /** `state` is what the project's last save wrote; the current state may have moved on since */
  markSaved(state = this.current) {
    this.savedCursor = state ? this.entries.indexOf(state) : -1
  }

  undo(): HistoryStep | null {
    if (!this.canUndo) return null
    const reverted = this.entries[this.cursor]
    this.cursor--
    return { state: this.entries[this.cursor], pageId: reverted.pageId }
  }

  redo(): HistoryStep | null {
    if (!this.canRedo) return null
    this.cursor++
    const state = this.entries[this.cursor]
    return { state, pageId: state.pageId }
  }

  private dropOldest() {
    this.entries.shift()
    this.cursor--
    this.savedCursor = this.savedCursor > 0 ? this.savedCursor - 1 : -1
  }

  private dropNewest() {
    this.entries.pop()
    if (this.savedCursor >= this.entries.length) this.savedCursor = -1
  }

  // The oldest states go first, then the furthest redo states. The current
  // state and its neighbours are never dropped, so one undo and one redo
  // always stay available.
  private trim() {
    const overLimit = () =>
      this.entries.length > this.limits.maxEntries || documentsSize(this.entries) > this.limits.maxSize
    while (overLimit()) {
      if (this.cursor > 1) this.dropOldest()
      else if (this.entries.length - 1 > this.cursor + 1) this.dropNewest()
      else break
    }
  }
}
