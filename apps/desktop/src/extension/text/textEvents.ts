/**
 * Relays canvas activity to rich text UI (toolbar, panel). The canvas is
 * created after that UI mounts and can be replaced, so the UI subscribes here
 * and the canvas side (TextInteractions, created with each canvas) publishes.
 */

/** change: selection, typing or formatting may differ. render: the canvas redrew (zoom, pan, layout) */
export type TextEventKind = 'change' | 'render'

type Listener = (kind: TextEventKind) => void

const listeners = new Set<Listener>()

export function subscribeTextEvents(listener: Listener): () => void {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

export function emitTextEvent(kind: TextEventKind) {
  listeners.forEach((listener) => listener(kind))
}
