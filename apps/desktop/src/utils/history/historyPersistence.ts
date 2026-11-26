import Dexie from 'dexie'
import type { Template } from '@/types/canvas'
import { buildDocumentState, type DocumentState } from './documentState'

/**
 * Keeps each project's undo history in IndexedDB so it survives closing the
 * project and restarting the app.
 *
 * States share most of their strings, so every distinct page / object JSON is
 * stored once as a chunk keyed by its content, and the history record lists
 * chunk keys. A save writes only chunks that are new and removes ones no state
 * refers to anymore.
 */

interface StoredPage {
  id: string
  meta: string
  objects: string[]
}

interface StoredEntry {
  pageId: string
  pages: StoredPage[]
}

interface StoredHistory {
  projectId: string
  cursor: number
  savedCursor: number
  savedFingerprint: string
  entries: StoredEntry[]
  updated: number
}

interface StoredChunk {
  projectId: string
  key: string
  data: string
}

export interface PersistedHistory {
  entries: DocumentState[]
  cursor: number
  /** Entry that matches the last project save, -1 if none */
  savedCursor: number
  /** fingerprint() of the project data that save wrote */
  savedFingerprint: string
}

class HistoryDB extends Dexie {
  public histories: Dexie.Table<StoredHistory, string>
  public chunks: Dexie.Table<StoredChunk, [string, string]>

  public constructor() {
    // Not prefixed with EUCLID: deleteDiscardedDB() deletes those per-session databases.
    super('EuclidHistory')
    this.version(1).stores({
      histories: 'projectId',
      chunks: '[projectId+key], projectId',
    })
    this.histories = this.table('histories')
    this.chunks = this.table('chunks')
  }
}

const db = new HistoryDB()

// 64-bit cyrb53-style hash; together with the length it identifies a chunk.
const hash = (text: string) => {
  let h1 = 0xdeadbeef
  let h2 = 0x41c6ce57
  for (let i = 0; i < text.length; i++) {
    const ch = text.charCodeAt(i)
    h1 = Math.imul(h1 ^ ch, 2654435761)
    h2 = Math.imul(h2 ^ ch, 1597334677)
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909)
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909)
  return (h2 >>> 0).toString(36) + (h1 >>> 0).toString(36)
}

export const contentKey = (text: string) => `${hash(text)}.${text.length.toString(36)}`

// Keys of the strings the last fingerprinted document held. Consecutive states
// of the history share their unchanged strings, so fingerprinting after an
// edit only hashes the objects that changed (autosave does it after every edit).
let fingerprintKeys = new Map<string, string>()

/** Identifies a document's content, to tell whether a project still matches its persisted history */
export const documentFingerprint = (state: DocumentState): string => {
  const keys = new Map<string, string>()
  const keyOf = (text: string) => {
    let key = keys.get(text) ?? fingerprintKeys.get(text)
    if (key === undefined) key = contentKey(text)
    keys.set(text, key)
    return key
  }
  const value = contentKey(state.pages.map((page) => `${keyOf(page.meta)}:${page.objects.map(keyOf).join(',')}`).join('|'))
  fingerprintKeys = keys
  return value
}

/** documentFingerprint of saved project data (pages as stored, possibly incomplete) */
export const fingerprint = (data: readonly Partial<Template>[]) => documentFingerprint(buildDocumentState(data as Template[], 0))

interface ProjectChunks {
  /** Content → chunk key, for strings the persisted history uses */
  keys: Map<string, string>
  /** Chunk keys currently in the database */
  stored: Set<string>
}

const projectChunks = new Map<string, ProjectChunks>()

const chunksOf = async (projectId: string): Promise<ProjectChunks> => {
  let chunks = projectChunks.get(projectId)
  if (!chunks) {
    const stored = await db.chunks.where('projectId').equals(projectId).primaryKeys()
    chunks = { keys: new Map(), stored: new Set(stored.map(([, key]) => key)) }
    projectChunks.set(projectId, chunks)
  }
  return chunks
}

// Writes for one project run one after another so chunk bookkeeping stays exact.
let writeQueue: Promise<void> = Promise.resolve()

const enqueue = (write: () => Promise<void>) => {
  const next = writeQueue.then(write, write)
  writeQueue = next.catch((error) => console.warn('Saving undo history failed:', error))
  return writeQueue
}

export const saveHistory = (projectId: string, history: PersistedHistory): Promise<void> => {
  // Capture the states now; the live history keeps changing while the write waits.
  const entries = history.entries.slice()
  const { cursor, savedCursor, savedFingerprint } = history

  return enqueue(async () => {
    const chunks = await chunksOf(projectId)
    const referenced = new Map<string, string>()
    const keyOf = (text: string) => {
      let key = chunks.keys.get(text)
      if (!key) {
        key = contentKey(text)
        chunks.keys.set(text, key)
      }
      referenced.set(key, text)
      return key
    }

    const stored: StoredEntry[] = entries.map((state) => ({
      pageId: state.pageId,
      pages: state.pages.map((page) => ({
        id: page.id,
        meta: keyOf(page.meta),
        objects: page.objects.map(keyOf),
      })),
    }))

    const added: StoredChunk[] = []
    referenced.forEach((data, key) => {
      if (!chunks.stored.has(key)) added.push({ projectId, key, data })
    })
    const removed = [...chunks.stored].filter((key) => !referenced.has(key))

    await db.transaction('rw', db.histories, db.chunks, async () => {
      if (added.length) await db.chunks.bulkPut(added)
      await db.histories.put({ projectId, cursor, savedCursor, savedFingerprint, entries: stored, updated: Date.now() })
      if (removed.length) await db.chunks.bulkDelete(removed.map((key) => [projectId, key] as [string, string]))
    })

    chunks.stored = new Set(referenced.keys())
    chunks.keys = new Map([...referenced].map(([key, text]) => [text, key]))
  })
}

export const loadHistory = async (projectId: string): Promise<PersistedHistory | null> => {
  await writeQueue
  try {
    const record = await db.histories.get(projectId)
    if (!record) return null
    const rows = await db.chunks.where('projectId').equals(projectId).toArray()
    const data = new Map(rows.map((row) => [row.key, row.data]))
    const resolve = (key: string) => {
      const text = data.get(key)
      if (text === undefined) throw new Error(`Undo history chunk ${key} is missing`)
      return text
    }

    const entries = record.entries.map((entry): DocumentState => ({
      pageId: entry.pageId,
      pages: entry.pages.map((page) => ({
        id: page.id,
        meta: resolve(page.meta),
        objects: page.objects.map(resolve),
      })),
    }))

    projectChunks.set(projectId, {
      keys: new Map([...data].map(([key, text]) => [text, key])),
      stored: new Set(data.keys()),
    })
    return {
      entries,
      cursor: record.cursor,
      savedCursor: record.savedCursor,
      savedFingerprint: record.savedFingerprint,
    }
  } catch (error) {
    console.warn('Undo history could not be restored:', error)
    return null
  }
}

export const deleteHistory = (projectId: string): Promise<void> => {
  projectChunks.delete(projectId)
  return enqueue(async () => {
    await db.transaction('rw', db.histories, db.chunks, async () => {
      await db.histories.delete(projectId)
      await db.chunks.where('projectId').equals(projectId).delete()
    })
  })
}

/** Release the in-memory chunk index of a project that is no longer open */
export const forgetHistory = (projectId: string) => {
  projectChunks.delete(projectId)
}
