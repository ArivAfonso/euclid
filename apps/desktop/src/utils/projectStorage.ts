import Dexie from 'dexie'
import type { Template } from '@/types/canvas'
import { getTemplateArtboardSize } from '@/utils/projectImport'

/**
 * The saved projects, kept in IndexedDB (they used to be one localStorage
 * item, which WebKit and Chromium cap at about 5 MB for all projects together).
 *
 * What the Projects page lists is held in memory and read synchronously. A
 * project's pages, which can be megabytes of embedded photos, are stored as
 * JSON text in a table of their own and only read when something needs them.
 *
 * Every write reports whether storage took it, and the list in memory changes
 * only once it did: a project that is listed is a project that is stored.
 *
 * No store imports here: the history store saves through this module, and
 * the stores must not depend on the useProjects hook.
 */

export interface SavedProject {
  id: string
  name: string
  description: string
  width: number
  height: number
  thumbnail: string
  created: number
  modified: number
  folderId?: string | null // The folder this project belongs to (null = root)
  position?: number // Place in the list, highest first (set when it's stored)
}

/** A project with its pages, as it is added */
export interface NewProject extends SavedProject {
  canvasData: Template[]
}

interface ProjectPages {
  id: string
  json: string
}

/** Where projects were kept before IndexedDB; moved over by loadProjects() */
export const LEGACY_PROJECTS_KEY = 'NEXT_SAVED_PROJECTS'

// ── Autosave setting ──
// On unless turned off (File → Auto Save, Settings). A new key: the old
// 'autoSave' toggle never saved anything, so what it holds means nothing.
const AUTOSAVE_KEY = 'euclid-autosave'

/** Save the open project after every edit */
export const isAutosaveOn = (): boolean => {
  try {
    return localStorage.getItem(AUTOSAVE_KEY) !== 'false'
  } catch {
    return true
  }
}

const autosaveListeners = new Set<() => void>()

/** Called after the setting changes (the history store saves what's pending when it's turned on) */
export const onAutosaveChange = (listener: () => void) => {
  autosaveListeners.add(listener)
  return () => autosaveListeners.delete(listener)
}

export const setAutosave = (on: boolean) => {
  try {
    localStorage.setItem(AUTOSAVE_KEY, String(on))
  } catch {
    // Storage unavailable: the setting just isn't remembered
  }
  autosaveListeners.forEach((listener) => listener())
}

class ProjectsDB extends Dexie {
  public projects: Dexie.Table<SavedProject, string>
  public pages: Dexie.Table<ProjectPages, string>

  public constructor() {
    // Not prefixed with EUCLID: deleteDiscardedDB() deletes those per-session databases.
    super('EuclidProjects')
    this.version(1).stores({
      projects: 'id',
      pages: 'id',
    })
    this.projects = this.table('projects')
    this.pages = this.table('pages')
  }
}

const db = new ProjectsDB()

let projects: SavedProject[] = []

const byPosition = (a: SavedProject, b: SavedProject) => (b.position ?? 0) - (a.position ?? 0)

// Reads and writes run one after another, so each sees what the ones before it did
let queue: Promise<unknown> = Promise.resolve()

const enqueue = <T>(operation: () => Promise<T>): Promise<T> => {
  const result = queue.then(operation)
  queue = result.catch(() => undefined)
  return result
}

let persistenceRequested = false

/** Ask the browser not to clear the projects when the disk runs low */
const requestPersistence = () => {
  if (persistenceRequested) return
  persistenceRequested = true
  navigator.storage?.persist?.().catch(() => undefined)
}

/** Queue a write; false if storage didn't take it (disk full ...) */
const write = (operation: () => Promise<boolean>): Promise<boolean> =>
  enqueue(async () => {
    try {
      const written = await operation()
      if (written) requestPersistence()
      return written
    } catch (error) {
      console.error('Error saving projects:', error)
      return false
    }
  })

/** Resolves once everything asked for so far has been written (or refused) */
export const projectWritesDone = (): Promise<void> => enqueue(async () => undefined)

/**
 * Move projects saved in localStorage to the database. The localStorage copy
 * is removed only after the database has committed them, so a failure
 * leaves it for the next try.
 */
const importLegacyProjects = async () => {
  const stored = localStorage.getItem(LEGACY_PROJECTS_KEY)
  if (stored === null) return

  let legacy: NewProject[]
  try {
    legacy = JSON.parse(stored)
    if (!Array.isArray(legacy)) throw new Error('not a list')
  } catch (error) {
    // Unreadable, but not ours to throw away
    console.error('Error reading the projects in localStorage:', error)
    return
  }

  await db.transaction('rw', db.projects, db.pages, async () => {
    for (const [index, { canvasData, ...project }] of legacy.entries()) {
      // Already moved (removing the localStorage copy failed then), and maybe edited since
      const current = await db.projects.get(project.id)
      if (current && current.modified >= project.modified) continue
      // Projects saved before the artboard size was derived properly carry the
      // zoomed template size (a 1080×2440 design listed as 353×798)
      const size = canvasData?.[0] ? getTemplateArtboardSize(canvasData[0]) : undefined
      // The list was newest first. New projects get larger positions than these (see addProjects).
      await db.projects.put({ ...project, ...size, position: current?.position ?? legacy.length - index })
      await db.pages.put({ id: project.id, json: JSON.stringify(canvasData ?? []) })
    }
  })
  localStorage.removeItem(LEGACY_PROJECTS_KEY)
  requestPersistence()
}

/**
 * Read the list from the database: once before the app mounts, then again
 * whenever the Projects page opens (another tab may have changed it).
 * False if saved projects couldn't be read.
 */
export const loadProjects = (): Promise<boolean> =>
  enqueue(async () => {
    try {
      let imported = true
      await importLegacyProjects().catch((error) => {
        console.error('Error moving projects out of localStorage:', error)
        imported = false
      })
      projects = (await db.projects.toArray()).sort(byPosition)
      return imported
    } catch (error) {
      console.error('Error loading projects:', error)
      return false
    }
  })

/** All saved projects, without their pages. Never edited in place: a change makes a new array. */
export const readProjects = (): SavedProject[] => projects

/** A project's pages as last saved; null if there is no such project. Rejects if they can't be read. */
export const readProjectPages = (projectId: string): Promise<Template[] | null> =>
  enqueue(async () => {
    const pages = await db.pages.get(projectId)
    return pages ? (JSON.parse(pages.json) as Template[]) : null
  })

/** Add projects at the front of the list, all or none */
export const addProjects = (added: NewProject[]): Promise<boolean> => {
  // Serialized now: the templates belong to the caller and may change while the write waits
  const pages = added.map(({ id, canvasData }): ProjectPages => ({ id, json: JSON.stringify(canvasData) }))
  return write(async () => {
    // Time based, so they also come out on top if the list couldn't be read
    const first = Math.max(Date.now(), (projects[0]?.position ?? 0) + 1)
    const rows = added.map(({ canvasData: _pages, ...project }, index): SavedProject => ({
      ...project,
      position: first + added.length - 1 - index,
    }))
    await db.transaction('rw', db.projects, db.pages, async () => {
      await db.projects.bulkAdd(rows)
      await db.pages.bulkAdd(pages)
    })
    projects = [...rows, ...projects]
    return true
  })
}

const applyChanges = (projectIds: string[], changes: Partial<SavedProject>, pages?: ProjectPages) =>
  write(async () => {
    const updated = await db.transaction('rw', db.projects, db.pages, async () => {
      const rows = await db.projects.bulkGet(projectIds)
      // Deleted, maybe in another tab: don't bring it back
      if (!rows.every((row) => !!row)) return null
      const next = rows.map((row): SavedProject => ({ ...row!, ...changes }))
      await db.projects.bulkPut(next)
      if (pages) await db.pages.put(pages)
      return new Map(next.map((project) => [project.id, project]))
    })
    if (!updated) return false
    projects = projects.map((project) => updated.get(project.id) ?? project)
    return true
  })

/** Change what is listed for some projects. False if one doesn't exist or storage didn't take it. */
export const updateProjects = (projectIds: string[], changes: Partial<SavedProject>): Promise<boolean> =>
  applyChanges(projectIds, changes)

/**
 * Save a project's pages, given as JSON text (as the history already holds
 * them, see documentToJSON), along with changes to what is listed for it.
 * False if there is no such project or storage didn't take it.
 */
export const saveProjectPages = (projectId: string, pagesJSON: string, changes: Partial<SavedProject>): Promise<boolean> =>
  applyChanges([projectId], changes, { id: projectId, json: pagesJSON })

export const removeProjects = (projectIds: string[]): Promise<boolean> =>
  write(async () => {
    await db.transaction('rw', db.projects, db.pages, async () => {
      await db.projects.bulkDelete(projectIds)
      await db.pages.bulkDelete(projectIds)
    })
    projects = projects.filter((project) => !projectIds.includes(project.id))
    return true
  })
