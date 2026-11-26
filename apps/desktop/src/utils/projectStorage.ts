import type { Template } from '@/types/canvas'
import { getTemplateArtboardSize } from '@/utils/projectImport'
import { runWhenIdle } from '@/utils/async'

/**
 * The saved projects, kept in localStorage as one JSON list (NEXT_SAVED_PROJECTS).
 *
 * Reads are served from an in-memory list. Writes turn the list into JSON
 * reusing each project's JSON from the last write while it hasn't changed,
 * so saving one project doesn't re-serialize all the others. That keeps
 * autosave (a write after every edit) cheap however many projects there are.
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
  canvasData: Template[]
  created: number
  modified: number
  folderId?: string | null // The folder this project belongs to (null = root)
}

export const PROJECTS_STORAGE_KEY = 'NEXT_SAVED_PROJECTS'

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

let cache: SavedProject[] | null = null

// Projects saved before the artboard size was derived properly carry the
// zoomed template size (a 1080×2440 design listed as 353×798). Re-derive the
// real size from the saved template whenever projects are read from storage.
const withArtboardSize = (project: SavedProject): SavedProject => {
  const template = project?.canvasData?.[0]
  if (!template) return project
  const { width, height } = getTemplateArtboardSize(template)
  if (Math.abs(width - project.width) < 0.5 && Math.abs(height - project.height) < 0.5) {
    return project
  }
  return { ...project, width, height }
}

/** All saved projects (parsed once, then from memory) */
export const readProjects = (): SavedProject[] => {
  try {
    if (cache) return cache
    const stored = localStorage.getItem(PROJECTS_STORAGE_KEY)
    const parsed: SavedProject[] = stored ? JSON.parse(stored) : []
    cache = Array.isArray(parsed) ? parsed.map(withArtboardSize) : []
    return cache
  } catch (error) {
    console.error('Error loading projects:', error)
    return []
  }
}

/** Forget the in-memory list; the next read parses storage again */
export const invalidateProjects = () => {
  cache = null
}

// ── JSON reuse ──
// Project objects are replaced, not edited, when their data changes; the few
// in-place edits (rename, move, thumbnail) always bump `modified`. So an
// object with the same stamp still has the same JSON.
const stampOf = (project: SavedProject) =>
  `${project.modified}|${project.name}|${project.folderId ?? ''}|${project.thumbnail?.length ?? 0}|${project.width}x${project.height}`
const projectJSON = new WeakMap<SavedProject, { stamp: string; json: string }>()

const jsonOf = (project: SavedProject): string => {
  const stamp = stampOf(project)
  const cached = projectJSON.get(project)
  if (cached && cached.stamp === stamp) return cached.json
  const json = JSON.stringify(project)
  projectJSON.set(project, { stamp, json })
  return json
}

/** The list as stored: same text as JSON.stringify(projects) */
export const stringifyProjects = (projects: SavedProject[]): string => `[${projects.map(jsonOf).join(',')}]`

let warming: { dispose(): void } | null = null

/**
 * Serialize the projects' JSON ahead of time, a little at a time while the
 * browser is idle, so the first save of a session doesn't have to do it all
 * at once.
 */
export const warmProjectsJSON = () => {
  if (warming) return
  const projects = readProjects()
  let next = 0
  const step = (idle: IdleDeadline) => {
    // At least one project per slice, more while the slice lasts
    let done = 0
    while (next < projects.length && (done++ === 0 || idle.timeRemaining() > 4)) jsonOf(projects[next++])
    warming = next < projects.length ? runWhenIdle(step) : null
  }
  warming = runWhenIdle(step)
}

/** Write the list to storage; false if it couldn't be (storage full …) */
const persist = (): boolean => {
  try {
    localStorage.setItem(PROJECTS_STORAGE_KEY, stringifyProjects(cache ?? []))
    return true
  } catch (error) {
    console.error('Error saving projects:', error)
    return false
  }
}

let pendingWrite: { dispose(): void } | null = null

/**
 * Replace the list. The in-memory copy updates at once; storage is written
 * right away when `synchronous` (data that must survive a navigation or close),
 * otherwise when the browser is idle (one write for several quick changes).
 */
export const writeProjects = (projects: SavedProject[], synchronous = false): boolean => {
  cache = projects
  if (synchronous) {
    pendingWrite?.dispose()
    pendingWrite = null
    return persist()
  }
  if (pendingWrite) return true
  pendingWrite = runWhenIdle(() => {
    pendingWrite = null
    persist()
  }, 2000)
  return true
}

/**
 * Save a project's pages given as JSON text (as the history already holds
 * them, see documentToJSON), without parsing or re-serializing them. The
 * project's `canvasData` is parsed from that text only if something reads it.
 * Returns false if there is no such project or storage couldn't take it.
 */
export const saveProjectDocument = (projectId: string, pagesJSON: string, size: { width: number; height: number }): boolean => {
  const projects = readProjects()
  const index = projects.findIndex((project) => project.id === projectId)
  if (index === -1) return false

  const { canvasData: _previous, ...rest } = projects[index]
  const meta = { ...rest, width: size.width, height: size.height, modified: Date.now() }
  const project = { ...meta } as SavedProject
  let parsed: Template[] | undefined
  Object.defineProperty(project, 'canvasData', {
    enumerable: true,
    configurable: true,
    get: () => (parsed ??= JSON.parse(pagesJSON) as Template[]),
    set: (value: Template[]) => {
      parsed = value
      projectJSON.delete(project)
    },
  })
  const metaJSON = JSON.stringify(meta)
  projectJSON.set(project, { stamp: stampOf(project), json: `${metaJSON.slice(0, -1)},"canvasData":${pagesJSON}}` })

  const next = projects.slice()
  next[index] = project
  return writeProjects(next, true)
}
