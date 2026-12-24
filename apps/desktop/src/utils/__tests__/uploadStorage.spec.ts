import Dexie from 'dexie'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import {
  LEGACY_UPLOADS_KEY,
  MAX_UPLOADS,
  addUploads,
  clearUploads,
  loadUploads,
  moveLegacyUploads,
  removeUpload,
  uploads,
} from '@/utils/uploadStorage'

/** The list as the database holds it, read past utils/uploadStorage */
const readStored = async (): Promise<string[]> => {
  const db = await new Dexie('EuclidUploads').open()
  try {
    const rows = await db.table('images').toArray()
    const images = new Map(rows.map((row) => [row.id, row.src]))
    const ids: number[] = (await db.table('order').get('order'))?.ids ?? []
    // No row may outlive its place in the list
    expect(rows).toHaveLength(ids.length)
    return ids.map((id) => images.get(id))
  } finally {
    db.close()
  }
}

const refuseWrites = () => {
  const spies = (['add', 'put'] as const).map((method) =>
    vi.spyOn(IDBObjectStore.prototype, method).mockImplementation(() => {
      throw new DOMException('The quota has been exceeded.', 'QuotaExceededError')
    }))
  return () => spies.forEach((spy) => spy.mockRestore())
}

beforeEach(async () => {
  await clearUploads()
})

describe('uploadStorage', () => {
  it('keeps the list in the order it was built, without repeats', async () => {
    await addUploads(['a', 'b'])
    await addUploads(['c'], { atFront: true })
    await addUploads(['b', 'd'])
    expect(uploads.value).toEqual(['c', 'a', 'b', 'd'])
    await addUploads(['b'], { atFront: true })
    await removeUpload('a')

    expect(uploads.value).toEqual(['b', 'c', 'd'])
    expect(await readStored()).toEqual(['b', 'c', 'd'])
    expect(localStorage.getItem(LEGACY_UPLOADS_KEY)).toBeNull()
  })

  it('writes nothing when nothing changes', async () => {
    await addUploads(['a', 'b'])
    const list = uploads.value
    const put = vi.spyOn(IDBObjectStore.prototype, 'put')
    await addUploads(['b', 'a'])
    await loadUploads()

    expect(put).not.toHaveBeenCalled()
    expect(uploads.value).toBe(list)
    put.mockRestore()
  })

  it(`keeps the first ${MAX_UPLOADS}`, async () => {
    await addUploads(Array.from({ length: MAX_UPLOADS }, (_, i) => `image-${i}`))
    await addUploads(['newest'], { atFront: true })

    const stored = await readStored()
    expect(stored).toHaveLength(MAX_UPLOADS)
    expect(stored[0]).toBe('newest')
    expect(stored).not.toContain(`image-${MAX_UPLOADS - 1}`)
  })

  it('moves the localStorage list over, behind anything already stored', async () => {
    await addUploads(['kept'])
    localStorage.setItem(LEGACY_UPLOADS_KEY, JSON.stringify(['old-1', 'kept', 'old-2']))
    await moveLegacyUploads()

    expect(await readStored()).toEqual(['kept', 'old-1', 'old-2'])
    expect(localStorage.getItem(LEGACY_UPLOADS_KEY)).toBeNull()
  })

  it('moves the old list before a change made to it', async () => {
    localStorage.setItem(LEGACY_UPLOADS_KEY, JSON.stringify(['old']))
    await addUploads(['new'], { atFront: true })
    expect(await readStored()).toEqual(['new', 'old'])
  })

  it('leaves an unreadable old list where it is', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined)
    localStorage.setItem(LEGACY_UPLOADS_KEY, 'not json')

    expect(await addUploads(['new'])).toBe(true)
    expect(localStorage.getItem(LEGACY_UPLOADS_KEY)).toBe('not json')
    vi.restoreAllMocks()
  })

  it('changes nothing when storage refuses, and keeps the old list for later', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined)
    await addUploads(['a'])
    localStorage.setItem(LEGACY_UPLOADS_KEY, JSON.stringify(['old']))
    const restore = refuseWrites()

    expect(await addUploads(['b'])).toBe(false)
    expect(uploads.value).toEqual(['a'])
    expect(localStorage.getItem(LEGACY_UPLOADS_KEY)).not.toBeNull()

    restore()
    expect(await addUploads(['b'])).toBe(true)
    expect(await readStored()).toEqual(['a', 'old', 'b'])
    vi.restoreAllMocks()
  })
})
