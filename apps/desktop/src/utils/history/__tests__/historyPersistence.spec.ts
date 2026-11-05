import { describe, expect, it } from 'vitest'
import Dexie from 'dexie'
import type { DocumentState } from '@/utils/history/documentState'
import {
  contentKey,
  deleteHistory,
  fingerprint,
  loadHistory,
  saveHistory,
} from '@/utils/history/historyPersistence'

const image = 'data:image/png;base64,' + 'A'.repeat(5000)

const state = (objects: string[], pageId = 'p1'): DocumentState => ({
  pageId,
  pages: [{ id: pageId, meta: '{"width":800}', objects }],
})

const chunkCount = async (projectId: string) => {
  const db = new Dexie('EuclidHistory')
  await db.open()
  const count = await db.table('chunks').where('projectId').equals(projectId).count()
  db.close()
  return count
}

describe('utils/history/historyPersistence', () => {
  it('restores a saved history with its position and saved marker', async () => {
    const entries = [state(['{"id":"a"}']), state(['{"id":"a"}', `{"id":"b","src":"${image}"}`])]
    await saveHistory('project-1', { entries, cursor: 1, savedCursor: 0, savedFingerprint: 'fp' })

    const loaded = await loadHistory('project-1')

    expect(loaded?.entries).toEqual(entries)
    expect(loaded?.cursor).toBe(1)
    expect(loaded?.savedCursor).toBe(0)
    expect(loaded?.savedFingerprint).toBe('fp')
  })

  it('stores a string shared by several states once, and loads it as one string', async () => {
    const shared = `{"id":"img","src":"${image}"}`
    const entries = [state([shared]), state([shared, '{"id":"x"}']), state([shared, '{"id":"y"}'])]
    await saveHistory('project-2', { entries, cursor: 2, savedCursor: 2, savedFingerprint: '' })

    // meta + shared + x + y
    expect(await chunkCount('project-2')).toBe(4)
    const loaded = await loadHistory('project-2')
    expect(loaded?.entries[2].pages[0].objects[0]).toBe(loaded?.entries[0].pages[0].objects[0])
  })

  it('removes chunks no state uses anymore', async () => {
    await saveHistory('project-3', { entries: [state(['{"id":"a"}']), state(['{"id":"b"}'])], cursor: 1, savedCursor: 1, savedFingerprint: '' })
    expect(await chunkCount('project-3')).toBe(3)

    await saveHistory('project-3', { entries: [state(['{"id":"b"}'])], cursor: 0, savedCursor: 0, savedFingerprint: '' })
    expect(await chunkCount('project-3')).toBe(2)
    expect((await loadHistory('project-3'))?.entries).toEqual([state(['{"id":"b"}'])])
  })

  it('keeps each project separate and deletes one without touching others', async () => {
    await saveHistory('project-4', { entries: [state(['{"id":"four"}'])], cursor: 0, savedCursor: 0, savedFingerprint: '' })
    await saveHistory('project-5', { entries: [state(['{"id":"five"}'])], cursor: 0, savedCursor: 0, savedFingerprint: '' })

    await deleteHistory('project-4')

    expect(await loadHistory('project-4')).toBeNull()
    expect(await chunkCount('project-4')).toBe(0)
    expect((await loadHistory('project-5'))?.entries[0].pages[0].objects).toEqual(['{"id":"five"}'])
  })

  it('returns null for a project without history', async () => {
    expect(await loadHistory('never-saved')).toBeNull()
  })

  it('identifies content by hash and length', () => {
    expect(contentKey('abc')).toBe(contentKey('abc'))
    expect(contentKey('abc')).not.toBe(contentKey('abd'))
    expect(fingerprint([{ id: 'p1', objects: [] }])).toBe(fingerprint(JSON.parse('[{"id":"p1","objects":[]}]')))
    expect(fingerprint([{ id: 'p1' }])).not.toBe(fingerprint([{ id: 'p2' }]))
  })
})
