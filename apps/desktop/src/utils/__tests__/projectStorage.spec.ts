import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { clearStoredProjects, readStoredProjects, refuseProjectWrites } from '@/__tests__/storedProjects'
import {
  LEGACY_PROJECTS_KEY,
  addProjects,
  isAutosaveOn,
  loadProjects,
  readProjectPages,
  readProjects,
  removeProjects,
  saveProjectPages,
  setAutosave,
  updateProjects,
  type NewProject,
} from '../projectStorage'

const project = (id: string, extra: Partial<NewProject> = {}): NewProject => ({
  id,
  name: id,
  description: '',
  width: 800,
  height: 600,
  thumbnail: '',
  canvasData: [{ id: `${id}-page`, zoom: 1, width: 800, height: 600, objects: [{ id: 'WorkSpaceDrawType', type: 'Rect', width: 800, height: 600 }] }] as any,
  created: 1,
  modified: 1,
  folderId: null,
  ...extra,
})

const listed = () => readProjects().map(({ id }) => id)
const stored = async () => (await readStoredProjects()).map(({ id }) => id)
const seedLegacy = (projects: unknown) => localStorage.setItem(LEGACY_PROJECTS_KEY, JSON.stringify(projects))

beforeEach(clearStoredProjects)

afterEach(() => {
  vi.restoreAllMocks()
})

describe('project storage', () => {
  it('stores projects and lists them newest first, also after a restart', async () => {
    expect(await addProjects([project('a')])).toBe(true)
    expect(await addProjects([project('b'), project('c')])).toBe(true)
    expect(listed()).toEqual(['b', 'c', 'a'])

    await loadProjects()
    expect(listed()).toEqual(['b', 'c', 'a'])
    expect((await readStoredProjects())[2]).toEqual(project('a'))
  })

  it('keeps pages out of the list and reads them on request', async () => {
    await addProjects([project('a')])
    expect(readProjects()[0]).not.toHaveProperty('canvasData')
    expect(await readProjectPages('a')).toEqual(project('a').canvasData)
    expect(await readProjectPages('missing')).toBeNull()
  })

  it('holds far more than localStorage could, whatever characters it contains', async () => {
    // A single curly quote used to halve what WebKit could hold
    const photo = `“${'x'.repeat(6_000_000)}”`
    const pages = [{ id: 'p', objects: [{ type: 'Image', src: photo }] }] as any
    expect(await addProjects([project('a', { canvasData: pages }), project('b', { canvasData: pages })])).toBe(true)
    expect(((await readProjectPages('b')) as any)[0].objects[0].src).toBe(photo)
  })

  it('saves a project’s pages from JSON text, leaving the others alone', async () => {
    await addProjects([project('a'), project('b')])
    const pages = '[{"id":"a-page","zoom":1,"objects":[{"id":"t","type":"Textbox"}]}]'

    expect(await saveProjectPages('a', pages, { width: 1080, height: 1920, modified: 2 })).toBe(true)

    expect(readProjects()[0]).toMatchObject({ id: 'a', width: 1080, height: 1920, modified: 2 })
    // The project reads back exactly as written, so its history fingerprint matches
    expect(JSON.stringify(await readProjectPages('a'))).toBe(pages)
    expect((await readStoredProjects())[1]).toEqual(project('b'))
  })

  it('makes a new list for every change, so views notice', async () => {
    await addProjects([project('a'), project('b')])
    const before = readProjects()
    await updateProjects(['a'], { name: 'renamed' })
    expect(readProjects()).not.toBe(before)
    expect(before[0].name).toBe('a')
    expect(readProjects().map(({ name }) => name)).toEqual(['renamed', 'b'])
  })

  it('does not bring a deleted project back', async () => {
    await addProjects([project('a'), project('b')])
    expect(await removeProjects(['a'])).toBe(true)
    expect(await saveProjectPages('a', '[]', { modified: 2 })).toBe(false)
    expect(await updateProjects(['a'], { name: 'x' })).toBe(false)
    expect(await stored()).toEqual(['b'])
    expect(await readProjectPages('a')).toBeNull()
  })

  it('reports refused writes and keeps listing what is really stored', async () => {
    await addProjects([project('a')])
    vi.spyOn(console, 'error').mockImplementation(() => {})
    const refused = refuseProjectWrites()

    expect(await addProjects([project('b'), project('c')])).toBe(false)
    expect(await saveProjectPages('a', '[]', { modified: 2 })).toBe(false)
    expect(await updateProjects(['a'], { name: 'x' })).toBe(false)
    expect(listed()).toEqual(['a'])
    expect(readProjects()[0].name).toBe('a')

    refused.restore()
    expect(await readStoredProjects()).toEqual([project('a')])
    // And it works again once there is room
    expect(await addProjects([project('b')])).toBe(true)
    expect(listed()).toEqual(['b', 'a'])
  })

  it('adds all of an import or none of it', async () => {
    await addProjects([project('taken')])
    vi.spyOn(console, 'error').mockImplementation(() => {})
    expect(await addProjects([project('new'), project('taken')])).toBe(false)
    expect(await stored()).toEqual(['taken'])
  })

  it('remembers whether autosave is on (on by default)', () => {
    expect(isAutosaveOn()).toBe(true)
    setAutosave(false)
    expect(isAutosaveOn()).toBe(false)
    setAutosave(true)
    expect(isAutosaveOn()).toBe(true)
  })
})

describe('moving projects out of localStorage', () => {
  it('moves them in order, then frees the space', async () => {
    seedLegacy([project('newest'), project('older'), project('oldest')])
    expect(await loadProjects()).toBe(true)

    expect(listed()).toEqual(['newest', 'older', 'oldest'])
    expect((await readStoredProjects())[1]).toEqual(project('older'))
    expect(localStorage.getItem(LEGACY_PROJECTS_KEY)).toBeNull()

    await addProjects([project('new')])
    expect(listed()[0]).toBe('new')
  })

  it('keeps the localStorage copy when the database refuses it, and moves it next time', async () => {
    seedLegacy([project('a')])
    vi.spyOn(console, 'error').mockImplementation(() => {})
    const refused = refuseProjectWrites()
    expect(await loadProjects()).toBe(false)
    expect(JSON.parse(localStorage.getItem(LEGACY_PROJECTS_KEY)!)).toHaveLength(1)

    refused.restore()
    expect(await loadProjects()).toBe(true)
    expect(listed()).toEqual(['a'])
    expect(localStorage.getItem(LEGACY_PROJECTS_KEY)).toBeNull()
  })

  it('does not overwrite newer edits if the same copy is found again', async () => {
    seedLegacy([project('a')])
    await loadProjects()
    await saveProjectPages('a', '[{"id":"edited"}]', { name: 'edited', modified: 2 })

    seedLegacy([project('a')])
    await loadProjects()
    expect(readProjects()[0].name).toBe('edited')
    expect(await readProjectPages('a')).toEqual([{ id: 'edited' }])
  })

  it('leaves text it cannot read where it is', async () => {
    localStorage.setItem(LEGACY_PROJECTS_KEY, '{not valid json')
    vi.spyOn(console, 'error').mockImplementation(() => {})
    await loadProjects()
    expect(readProjects()).toEqual([])
    expect(localStorage.getItem(LEGACY_PROJECTS_KEY)).toBe('{not valid json')
  })
})
