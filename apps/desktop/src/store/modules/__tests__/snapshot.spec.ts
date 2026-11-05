import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { Rect } from 'fabric'
import { FabricCanvas } from '@/app/fabricCanvas'
import { useSnapshotStore, useTemplatesStore } from '@/store'
import type { Template } from '@/types/canvas'
import { serializeProjectTemplates } from '@/utils/serializeProject'

const h = vi.hoisted(() => ({ canvas: null as unknown }))

vi.mock('@/views/Canvas/useCanvas', () => ({
  default: () => [h.canvas],
}))

// Workspace overlays and viewport fitting need a laid-out editor
vi.mock('@/views/Canvas/useCommon', () => ({
  default: () => ({ initCommon: () => {} }),
}))
vi.mock('@/hooks/useCanvasScale', () => ({
  default: () => ({ setCanvasSize: () => {}, setCanvasTransform: () => {} }),
}))

const workspace = { id: 'WorkSpaceDrawType', type: 'Rect', left: 0, top: 0, width: 800, height: 600, fill: '#ffffff' }
const box = { id: 'box', type: 'Rect', left: 10, top: 10, width: 50, height: 50, fill: '#ff0000' }

const page = (id: string, objects: Record<string, unknown>[]): Template => ({
  id,
  version: '6.7.1',
  workSpace: { fillType: 0, left: 0, top: 0, angle: 0, scaleX: 1, scaleY: 1 },
  background: 'rgba(255,255,255,0)',
  zoom: 1,
  width: 800,
  height: 600,
  clip: 2,
  objects: objects as unknown as Template['objects'],
})

const canvas = () => h.canvas as FabricCanvas
const find = (id: string) => canvas().getObjects().find((object) => object.id === id)
const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

/** Edits always follow user input; changes without it count as part of what was just loaded */
const edit = async (change: () => unknown) => {
  window.dispatchEvent(new Event('pointerdown'))
  await change()
  window.dispatchEvent(new Event('pointerup'))
}

let projectCount = 0
let projectId = ''

/** Load pages onto the canvas as opening a project does */
const showProject = async (templates: Template[]) => {
  const templatesStore = useTemplatesStore()
  templatesStore.replaceProjectTemplates(JSON.parse(JSON.stringify(templates)))
  await templatesStore.renderTemplate()
}

const savedData = () => {
  const templatesStore = useTemplatesStore()
  return JSON.parse(JSON.stringify(serializeProjectTemplates(canvas(), templatesStore.templates, templatesStore.templateIndex)))
}

describe('store/snapshot', () => {
  beforeEach(async () => {
    setActivePinia(createPinia())
    h.canvas = new FabricCanvas(document.createElement('canvas'), { width: 800, height: 600 })
    projectId = `project-${++projectCount}`
    const templates = [page('p1', [workspace, box])]
    await showProject(templates)
    await useSnapshotStore().openProject(projectId, templates)
  })

  afterEach(async () => {
    await useSnapshotStore().closeProject()
  })

  it('starts with nothing to undo', () => {
    const store = useSnapshotStore()
    expect(store.canUndo).toBe(false)
    expect(store.canRedo).toBe(false)
  })

  it('undoes and redoes a property change made without any history call', async () => {
    const store = useSnapshotStore()
    await edit(() => find('box')!.set({ left: 300, fill: '#00ff00' }))

    await store.unDo()
    expect(find('box')!.left).toBe(10)
    expect(find('box')!.fill).toBe('#ff0000')
    expect(store.canRedo).toBe(true)

    await store.reDo()
    expect(find('box')!.left).toBe(300)
    expect(find('box')!.fill).toBe('#00ff00')
  })

  it('keeps unchanged objects in place when undoing on the same page', async () => {
    const page = find('WorkSpaceDrawType')
    await edit(() => find('box')!.set({ left: 300 }))

    await useSnapshotStore().unDo()
    expect(find('WorkSpaceDrawType')).toBe(page)
  })

  it('undoes adding and deleting objects', async () => {
    const store = useSnapshotStore()
    await edit(() => canvas().add(new Rect({ id: 'added', left: 100, top: 100, width: 20, height: 20 } as any)))
    await store.unDo()
    expect(find('added')).toBeUndefined()

    await store.reDo()
    expect(find('added')).toBeDefined()

    await edit(() => canvas().remove(find('box')!))
    await store.unDo()
    expect(find('box')).toBeDefined()
    expect(canvas().getObjects().map((object) => object.id)).toEqual(['WorkSpaceDrawType', 'box', 'added'])
  })

  it('undoes stacking order changes', async () => {
    await edit(() => canvas().add(new Rect({ id: 'top', left: 0, top: 0, width: 5, height: 5 } as any)))
    await useSnapshotStore().unDo()
    await useSnapshotStore().reDo()

    await edit(() => canvas().sendObjectToBack(find('top')!))
    await useSnapshotStore().unDo()
    expect(canvas().getObjects().map((object) => object.id)).toEqual(['WorkSpaceDrawType', 'box', 'top'])
  })

  it('undoes page changes and returns to the page they were made on', async () => {
    const store = useSnapshotStore()
    const templatesStore = useTemplatesStore()
    await edit(() => templatesStore.addTemplate(page('p2', [workspace])))
    expect(templatesStore.templates).toHaveLength(2)

    await store.unDo()
    expect(templatesStore.templates.map((template) => template.id)).toEqual(['p1'])
    expect(templatesStore.renderedTemplateId).toBe('p1')

    await store.reDo()
    expect(templatesStore.templates.map((template) => template.id)).toEqual(['p1', 'p2'])
    expect(templatesStore.currentTemplate.id).toBe('p2')
  })

  it('keeps the edits of the page being left when a page is added', async () => {
    const templatesStore = useTemplatesStore()
    await edit(() => find('box')!.set({ left: 444 }))
    await edit(() => templatesStore.addTemplate(page('p2', [workspace])))

    const firstPage = templatesStore.templates[0].objects.find((object: any) => object.id === 'box') as any
    expect(firstPage.left).toBe(444)
  })

  it('records a change once the pointer is released, not mid-drag', async () => {
    const store = useSnapshotStore()
    window.dispatchEvent(new Event('pointerdown'))
    find('box')!.set({ left: 50 })
    canvas().fire('object:modified', { target: find('box') } as any)
    await wait(400)
    expect(store.canUndo).toBe(false)

    window.dispatchEvent(new Event('pointerup'))
    await wait(400)
    expect(store.canUndo).toBe(true)
  })

  it('folds changes that follow loading (before any input) into the opened state', async () => {
    // e.g. text measured again once its font finished loading
    find('box')!.set({ width: 51 })
    await edit(() => {})
    await wait(400)
    expect(useSnapshotStore().canUndo).toBe(false)
  })

  it('does not record selection or other non-document changes', async () => {
    canvas().setActiveObject(find('box')!)
    canvas().discardActiveObject()
    window.dispatchEvent(new Event('pointerup'))
    await wait(400)
    expect(useSnapshotStore().canUndo).toBe(false)
  })

  it('resumes the history after the project is closed and opened again', async () => {
    const store = useSnapshotStore()
    await edit(() => find('box')!.set({ left: 222 }))
    // Saved, as on Ctrl+S / leaving the editor
    const saved = savedData()
    await store.markSaved(projectId, saved)
    await store.closeProject()

    await showProject(saved)
    await store.openProject(projectId, saved)
    expect(store.canUndo).toBe(true)

    await store.unDo()
    expect(find('box')!.left).toBe(10)
  })

  it('reopens an unsaved project at its saved state with the unsaved edits redoable', async () => {
    const store = useSnapshotStore()
    const original = [page('p1', [workspace, box])]
    await edit(() => find('box')!.set({ left: 333 }))
    await store.closeProject()

    await showProject(original)
    await store.openProject(projectId, original)
    expect(find('box')!.left).toBe(10)
    expect(store.canUndo).toBe(false)
    expect(store.canRedo).toBe(true)

    await store.reDo()
    expect(find('box')!.left).toBe(333)
  })

  it('keeps earlier steps when the project changed outside its history', async () => {
    const store = useSnapshotStore()
    await edit(() => find('box')!.set({ left: 120 }))
    await store.closeProject()

    const changed = [page('p1', [workspace, { ...box, left: 999 }])]
    await showProject(changed)
    await store.openProject(projectId, changed)
    expect(store.canUndo).toBe(true)

    await store.unDo()
    expect(find('box')!.left).toBe(120)
  })
})
