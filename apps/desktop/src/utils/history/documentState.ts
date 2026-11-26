import type { Template } from '@/types/canvas'

/**
 * Undo history works on whole-document states: every page with its settings
 * and objects, exactly as a project save writes them. Undo / redo restore a
 * recorded state, so any edit that changes the saved document can be
 * reverted, whichever panel, tool or menu made it.
 *
 * Each object is kept as its own JSON string. Strings that did not change are
 * reused from the previous state, so consecutive states share memory and
 * compare with cheap identity checks.
 */
export interface PageState {
  id: string
  /** The page's settings (size, background, workspace...) without its objects */
  meta: string
  objects: string[]
}

export interface DocumentState {
  pages: PageState[]
  /** Page the user was on when the state was recorded; brought back into view on undo / redo */
  pageId: string
}

// Guide visibility and locking are view settings applied to every guide on
// load, not part of the design, so toggling them must not become an undo step.
const viewOnlyProps: Record<string, Record<string, unknown>> = {
  ReferenceLine: { visible: true, evented: true },
}

const objectJSON = (object: Record<string, any>): string => {
  const fixed = viewOnlyProps[object?.type]
  return JSON.stringify(fixed ? { ...object, ...fixed } : object)
}

const pageMetaJSON = (template: Template): string => {
  const { objects, ...meta } = template
  return JSON.stringify(meta)
}

/**
 * Build a state from serialized templates. Pass the previous state so
 * unchanged strings are shared with it.
 */
export const buildDocumentState = (templates: Template[], pageIndex: number, previous?: DocumentState): DocumentState => {
  const known = new Map<string, string>()
  previous?.pages.forEach((page) => {
    known.set(page.meta, page.meta)
    page.objects.forEach((json) => known.set(json, json))
  })
  const share = (json: string) => known.get(json) ?? json

  const pages = templates.map((template): PageState => ({
    id: template.id,
    meta: share(pageMetaJSON(template)),
    objects: (template.objects ?? []).map((object) => share(objectJSON(object as Record<string, any>))),
  }))
  const page = templates[pageIndex] ?? templates[0]
  return { pages, pageId: page?.id ?? '' }
}

export const pageEquals = (a: PageState, b: PageState): boolean => {
  if (a === b) return true
  if (a.id !== b.id || a.meta !== b.meta || a.objects.length !== b.objects.length) return false
  return a.objects.every((json, index) => json === b.objects[index])
}

/** Same document content. Which page is in view does not count as a change. */
export const documentEquals = (a: DocumentState, b: DocumentState): boolean => {
  if (a === b) return true
  if (a.pages.length !== b.pages.length) return false
  return a.pages.every((page, index) => pageEquals(page, b.pages[index]))
}

export const pageToTemplate = (page: PageState): Template => ({
  ...JSON.parse(page.meta),
  objects: page.objects.map((json) => JSON.parse(json)),
})

export const documentToTemplates = (state: DocumentState): Template[] => state.pages.map(pageToTemplate)

/**
 * The document as saved project data (the JSON of documentToTemplates),
 * assembled from the strings the state already holds: nothing is parsed or
 * serialized again, so saving after every edit stays cheap.
 */
export const documentToJSON = (state: DocumentState): string =>
  `[${state.pages.map((page) => {
    const objects = `"objects":[${page.objects.join(',')}]`
    return page.meta === '{}' ? `{${objects}}` : `${page.meta.slice(0, -1)},${objects}}`
  }).join(',')}]`

/** Characters held by a set of states, counting shared strings once */
export const documentsSize = (states: DocumentState[]): number => {
  const seen = new Set<string>()
  let size = 0
  const count = (json: string) => {
    if (seen.has(json)) return
    seen.add(json)
    size += json.length
  }
  states.forEach((state) => state.pages.forEach((page) => {
    count(page.meta)
    page.objects.forEach(count)
  }))
  return size
}
