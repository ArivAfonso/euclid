import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  PROJECTS_STORAGE_KEY,
  invalidateProjects,
  isAutosaveOn,
  readProjects,
  saveProjectDocument,
  setAutosave,
  stringifyProjects,
  writeProjects,
  type SavedProject,
} from '../projectStorage'

const project = (id: string, extra: Partial<SavedProject> = {}): SavedProject => ({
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

const stored = () => JSON.parse(localStorage.getItem(PROJECTS_STORAGE_KEY) ?? '[]')

beforeEach(() => {
  localStorage.clear()
  invalidateProjects()
})

afterEach(() => {
  vi.restoreAllMocks()
})

describe('project storage', () => {
  it('writes the same text JSON.stringify would', () => {
    const projects = [project('a'), project('b', { folderId: 'f' })]
    expect(stringifyProjects(projects)).toBe(JSON.stringify(projects))
  })

  it('reuses a project’s JSON until it changes', () => {
    const a = project('a')
    const b = project('b')
    stringifyProjects([a, b])
    const spy = vi.spyOn(JSON, 'stringify')
    stringifyProjects([a, b])
    expect(spy).not.toHaveBeenCalled()

    // In-place edits bump `modified`, which makes it serialize that one again
    a.name = 'renamed'
    a.modified = 2
    const json = stringifyProjects([a, b])
    expect(spy).toHaveBeenCalledTimes(1)
    expect(JSON.parse(json)[0].name).toBe('renamed')
  })

  it('saves a project’s pages from JSON text, parsing them only when read', () => {
    writeProjects([project('a'), project('b')], true)
    const pages = '[{"id":"a-page","zoom":1,"objects":[{"id":"WorkSpaceDrawType","type":"Rect","width":1080,"height":1920},{"id":"t","type":"Textbox"}]}]'
    const parse = vi.spyOn(JSON, 'parse')

    expect(saveProjectDocument('a', pages, { width: 1080, height: 1920 })).toBe(true)
    // Written right away, the other project untouched
    expect(stored()[0].canvasData).toEqual(JSON.parse(pages))
    expect(stored()[0]).toMatchObject({ id: 'a', width: 1080, height: 1920 })
    expect(stored()[0].modified).toBeGreaterThan(1)
    expect(stored()[1]).toEqual(JSON.parse(JSON.stringify(project('b'))))

    parse.mockClear()
    const saved = readProjects()[0]
    expect(parse).not.toHaveBeenCalled()
    expect(saved.canvasData[0].objects).toHaveLength(2)
    // The project reads back exactly as written, so its history fingerprint matches
    expect(JSON.stringify(saved.canvasData)).toBe(pages)
  })

  it('does nothing for a project that is not saved', () => {
    writeProjects([project('a')], true)
    expect(saveProjectDocument('missing', '[]', { width: 1, height: 1 })).toBe(false)
    expect(stored()).toHaveLength(1)
  })

  it('reports a write storage refused, so it is tried again', () => {
    writeProjects([project('a')], true)
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new DOMException('The quota has been exceeded.', 'QuotaExceededError')
    })
    vi.spyOn(console, 'error').mockImplementation(() => {})
    expect(saveProjectDocument('a', '[]', { width: 1, height: 1 })).toBe(false)
  })

  it('remembers whether autosave is on (on by default)', () => {
    expect(isAutosaveOn()).toBe(true)
    setAutosave(false)
    expect(isAutosaveOn()).toBe(false)
    setAutosave(true)
    expect(isAutosaveOn()).toBe(true)
  })
})
