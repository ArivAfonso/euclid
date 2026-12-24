import Dexie from 'dexie'
import { shallowRef } from 'vue'

/**
 * The images in the Uploads panel, kept in IndexedDB as data URLs (they used to
 * be one localStorage item, which a few photos filled).
 *
 * Each image is a row of its own, and the order of the list is another, so a
 * change only writes what it changes. Changes run one after another, each on
 * top of the list as stored, so one made before the list has been read can't
 * replace it. The list here changes only once storage took the change.
 */

interface ImageRow {
  id?: number
  src: string
}

interface OrderRow {
  id: 'order'
  ids: number[]
}

/** Where the list was kept before IndexedDB */
export const LEGACY_UPLOADS_KEY = 'uploaded_images'

export const MAX_UPLOADS = 300

class UploadsDB extends Dexie {
  public images: Dexie.Table<ImageRow, number>
  public order: Dexie.Table<OrderRow, string>

  public constructor() {
    // Not prefixed with EUCLID: deleteDiscardedDB() deletes those per-session databases.
    super('EuclidUploads')
    this.version(1).stores({
      images: '++id',
      order: 'id',
    })
    this.images = this.table('images')
    this.order = this.table('order')
  }
}

const db = new UploadsDB()

/** The stored images, newest upload first */
export const uploads = shallowRef<string[]>([])

/** True once `uploads` holds what is stored */
export const uploadsRead = shallowRef(false)

// Rows already read or written, so their images aren't read again
const known = new Map<number, string>()

let queue: Promise<unknown> = Promise.resolve()

const enqueue = <T>(operation: () => Promise<T>): Promise<T> => {
  const result = queue.then(operation)
  queue = result.catch(() => undefined)
  return result
}

/** Store `change(list)` in place of the list. Rejects, changing nothing, if storage won't. */
const rewrite = async (change: (images: string[]) => string[]) => {
  const added = new Map<number, string>()
  const next = await db.transaction('rw', db.images, db.order, async () => {
    // Another tab may have changed the list
    const ids = (await db.order.get('order'))?.ids ?? []
    const unread = ids.filter((id) => !known.has(id))
    const rows = await db.images.bulkGet(unread)
    const read = new Map(rows.flatMap((row) => (row ? [[row.id!, row.src] as const] : [])))

    const idOf = new Map<string, number>()
    for (const id of ids) {
      const src = known.get(id) ?? read.get(id)
      if (src !== undefined) idOf.set(src, id)
    }

    const current = [...idOf.keys()]
    const images = [...new Set(change(current))].slice(0, MAX_UPLOADS)

    for (const [id, src] of read) added.set(id, src)
    if (images.length === current.length && images.every((src, index) => src === current[index])) return images

    const nextIds: number[] = []
    for (const src of images) {
      let id = idOf.get(src)
      if (id === undefined) {
        id = await db.images.add({ src })
        added.set(id, src)
      }
      nextIds.push(id)
    }
    const kept = new Set(nextIds)
    await db.images.bulkDelete(ids.filter((id) => !kept.has(id)))
    await db.order.put({ id: 'order', ids: nextIds })
    return images
  })

  // Only now that it's committed
  for (const [id, src] of added) known.set(id, src)
  const wanted = new Set(next)
  for (const [id, src] of known) if (!wanted.has(src)) known.delete(id)

  const unchanged = next.length === uploads.value.length && next.every((src, index) => src === uploads.value[index])
  if (!unchanged) uploads.value = next
  uploadsRead.value = true
}

/**
 * Move the list saved in localStorage to the database. The localStorage copy is
 * removed only after the database has committed it.
 */
const importLegacy = async () => {
  const stored = localStorage.getItem(LEGACY_UPLOADS_KEY)
  if (stored === null) return

  let legacy: unknown
  try {
    legacy = JSON.parse(stored)
    if (!Array.isArray(legacy)) throw new Error('not a list')
  } catch (error) {
    // Unreadable, but not ours to throw away
    console.error('Error reading the uploads in localStorage:', error)
    return
  }

  const images = legacy.filter((src): src is string => typeof src === 'string' && src !== '')
  await rewrite((current) => [...current, ...images])
  localStorage.removeItem(LEGACY_UPLOADS_KEY)
}

/** False if storage didn't take it (disk full ...) */
const update = (change: (images: string[]) => string[]): Promise<boolean> =>
  enqueue(async () => {
    try {
      // A failed move is tried again next time; it mustn't stop other changes
      await importLegacy().catch((error) => console.error('Error moving uploads out of localStorage:', error))
      await rewrite(change)
      return true
    } catch (error) {
      console.error('Error saving uploads:', error)
      return false
    }
  })

/** Move the old localStorage list over without reading the stored images */
export const moveLegacyUploads = (): Promise<void> =>
  enqueue(() => importLegacy().catch((error) => console.error('Error moving uploads out of localStorage:', error)))

/** Read the stored list into `uploads` (moving it out of localStorage first) */
export const loadUploads = (): Promise<boolean> => update((images) => images)

/** Add images at the front (moving any already listed there), or at the end */
export const addUploads = (added: string[], { atFront = false } = {}): Promise<boolean> =>
  update((images) => (atFront ? [...added, ...images] : [...images, ...added]))

export const removeUpload = (image: string): Promise<boolean> =>
  update((images) => images.filter((src) => src !== image))

export const clearUploads = (): Promise<boolean> => update(() => [])
