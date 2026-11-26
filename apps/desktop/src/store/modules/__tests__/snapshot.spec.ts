import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { Rect } from 'fabric'
import { FabricCanvas } from '@/app/fabricCanvas'
import { useSnapshotStore, useTemplatesStore } from '@/store'
import type { Template } from '@/types/canvas'
import { serializeProjectTemplates } from '@/utils/serializeProject'
import { PROJECTS_STORAGE_KEY, invalidateProjects, readProjects, setAutosave, writeProjects } from '@/utils/projectStorage'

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

  describe('autosave', () => {
    /** The project as stored, as the Projects page and reopening read it */
    const storedBox = () => {
      const projects = JSON.parse(localStorage.getItem(PROJECTS_STORAGE_KEY) ?? '[]')
      const project = projects.find((p: any) => p.id === projectId)
      return project?.canvasData[0].objects.find((o: any) => o.id === 'box')
    }

    beforeEach(async () => {
      localStorage.clear()
      invalidateProjects()
      setAutosave(true)
      const templates = [page('p1', [workspace, box])]
      writeProjects([{ id: projectId, name: 'P', description: '', width: 800, height: 600, thumbnail: '', canvasData: templates, created: 1, modified: 1 }], true)
      // Open it again now that it is stored
      await useSnapshotStore().openProject(projectId, readProjects()[0].canvasData)
    })

    it('saves an edit shortly after it, without waiting for the window to close', async () => {
      await edit(() => find('box')!.set({ left: 444 }))
      await wait(450)
      expect(storedBox().left).toBe(444)
    })

    it('does not save mid-drag, only once the drag ends', async () => {
      window.dispatchEvent(new Event('pointerdown'))
      find('box')!.set({ left: 50 })
      canvas().fire('object:modified', { target: find('box') } as any)
      await wait(450)
      expect(storedBox().left).toBe(10)

      window.dispatchEvent(new Event('pointerup'))
      await wait(450)
      expect(storedBox().left).toBe(50)
    })

    it('saves undo and redo too', async () => {
      const store = useSnapshotStore()
      await edit(() => find('box')!.set({ left: 300 }))
      await wait(450)
      await store.unDo()
      await wait(100)
      expect(storedBox().left).toBe(10)
    })

    it('does not rewrite a project that was only opened', async () => {
      const before = localStorage.getItem(PROJECTS_STORAGE_KEY)
      find('box')!.set({ width: 51 }) // a follow-up change after loading, before any input
      await edit(() => {})
      await wait(450)
      expect(localStorage.getItem(PROJECTS_STORAGE_KEY)).toBe(before)
    })

    it('reopens an autosaved project with its history', async () => {
      const store = useSnapshotStore()
      await edit(() => find('box')!.set({ left: 222 }))
      await wait(450)
      await store.closeProject()

      const saved = readProjects()[0].canvasData
      await showProject(saved)
      await store.openProject(projectId, saved)
      expect(find('box')!.left).toBe(222)
      expect(store.canUndo).toBe(true)
      await store.unDo()
      expect(find('box')!.left).toBe(10)
    })

    it('saves what is pending when the project closes', async () => {
      await edit(() => find('box')!.set({ left: 77 }))
      await useSnapshotStore().closeProject()
      expect(storedBox().left).toBe(77)
    })

    describe('save status', () => {
      /** Every status the store passes through from now on */
      const watchStatus = () => {
        const seen: string[] = []
        useSnapshotStore().$subscribe((_, state) => {
          if (seen.at(-1) !== state.saveStatus) seen.push(state.saveStatus)
        })
        return seen
      }

      it('is saved when a project opens', () => {
        const store = useSnapshotStore()
        expect(store.saveStatus).toBe('saved')
        expect(store.savedAt).toBeNull()
      })

      it('goes saving, then saved, for an edit', async () => {
        const seen = watchStatus()
        await edit(() => find('box')!.set({ left: 444 }))
        await wait(450)
        expect(seen).toEqual(['saving', 'saved'])
        expect(useSnapshotStore().savedAt).toBeGreaterThan(0)
      })

      it('says changes are waiting while text is typed', async () => {
        const store = useSnapshotStore()
        canvas().fire('text:changed', { target: find('box') } as any)
        expect(store.saveStatus).toBe('pending')
        await wait(450)
        expect(store.saveStatus).toBe('saved') // nothing differed once it was read
      })

      it('says changes are waiting when autosave is off, until saved or autosave is turned on', async () => {
        const store = useSnapshotStore()
        setAutosave(false)
        expect(store.autosave).toBe(false)
        await edit(() => find('box')!.set({ left: 555 }))
        await wait(450)
        expect(store.saveStatus).toBe('pending')

        expect(store.saveNow()).toBe(true)
        expect(store.saveStatus).toBe('saved')
        expect(storedBox().left).toBe(555)

        await edit(() => find('box')!.set({ left: 556 }))
        await wait(450)
        expect(store.saveStatus).toBe('pending')
        setAutosave(true) // writes what is waiting
        await wait(100)
        expect(store.saveStatus).toBe('saved')
        expect(storedBox().left).toBe(556)
      })

      it('says so when storage is full, and tries again on request', async () => {
        const store = useSnapshotStore()
        vi.spyOn(console, 'error').mockImplementation(() => {})
        const setItem = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
          throw new DOMException('The quota has been exceeded.', 'QuotaExceededError')
        })
        await edit(() => find('box')!.set({ left: 321 }))
        await wait(450)
        expect(store.saveStatus).toBe('failed')

        // Not hammered on every click while it can't work
        const attempts = setItem.mock.calls.length
        window.dispatchEvent(new Event('pointerup'))
        await wait(450)
        expect(setItem.mock.calls.length).toBe(attempts)
        expect(store.saveStatus).toBe('failed')

        expect(store.saveNow()).toBe(false)
        expect(store.saveStatus).toBe('failed')

        setItem.mockRestore()
        expect(store.saveNow()).toBe(true)
        expect(store.saveStatus).toBe('saved')
        expect(storedBox().left).toBe(321)
      })

      it('retries by itself on the next change after a failure', async () => {
        const store = useSnapshotStore()
        vi.spyOn(console, 'error').mockImplementation(() => {})
        const setItem = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
          throw new DOMException('The quota has been exceeded.', 'QuotaExceededError')
        })
        await edit(() => find('box')!.set({ left: 100 }))
        await wait(450)
        expect(store.saveStatus).toBe('failed')

        setItem.mockRestore()
        await edit(() => find('box')!.set({ left: 101 }))
        await wait(450)
        expect(store.saveStatus).toBe('saved')
        expect(storedBox().left).toBe(101)
      })

      it('reports a failed full save, and nothing once the project is closed', async () => {
        const store = useSnapshotStore()
        store.markSaveFailed(projectId)
        expect(store.saveStatus).toBe('failed')
        await store.closeProject()
        expect(store.saveStatus).toBe('none')
      })
    })

    it('leaves the saved project alone when autosave is off', async () => {
      setAutosave(false)
      await edit(() => find('box')!.set({ left: 555 }))
      await wait(450)
      expect(storedBox().left).toBe(10)
      setAutosave(true)
    })
  })
})

