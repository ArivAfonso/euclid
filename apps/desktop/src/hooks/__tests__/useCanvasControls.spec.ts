import { beforeEach, describe, expect, it, vi } from 'vitest'
import { nextTick } from 'vue'
import { createPinia, setActivePinia } from 'pinia'
import { WorkSpaceClipType, WorkSpaceSafeType } from '@/configs/canvas'

const h = vi.hoisted(() => ({
  canvas: undefined as unknown,
}))

vi.mock('@/views/Canvas/useCanvas', () => ({
  default: () => [h.canvas],
}))

// The real store barrel pulls in fabric.js and the full editor runtime; these controls only
// need the line flags and the space-key (pan) state, so stand-ins with the same shape are used.
vi.mock('@/store', async () => {
  const { defineStore } = await import('pinia')
  return {
    useFabricStore: defineStore('fabric', {
      state: () => ({ showClip: false, showSafe: false }),
    }),
    useKeyboardStore: defineStore('keyboard', {
      state: () => ({ spaceKeyState: false }),
      actions: {
        setSpaceKeyState(active: boolean) {
          this.spaceKeyState = active
        },
      },
    }),
  }
})

const KEY = 'showCanvasControls'

/** The visibility flag lives at module level, so each test loads a fresh copy of the hook */
const loadHook = async () => (await import('@/hooks/useCanvasControls')).default

const makeCanvas = () => {
  const objects = [
    { id: WorkSpaceClipType, visible: false, set(props: object) { Object.assign(this, props) } },
    { id: WorkSpaceSafeType, visible: false, set(props: object) { Object.assign(this, props) } },
    { id: 'other', visible: true, set(props: object) { Object.assign(this, props) } },
  ]
  return { objects, getObjects: () => objects, renderAll: vi.fn() }
}

describe('hooks/useCanvasControls', () => {
  beforeEach(() => {
    localStorage.clear()
    h.canvas = undefined
    vi.resetModules()
    setActivePinia(createPinia())
  })

  describe('showCanvasControls', () => {
    it('is on by default', async () => {
      const useCanvasControls = await loadHook()
      expect(useCanvasControls().showCanvasControls.value).toBe(true)
    })

    it('restores a saved off state', async () => {
      localStorage.setItem(KEY, 'false')
      const useCanvasControls = await loadHook()
      expect(useCanvasControls().showCanvasControls.value).toBe(false)
    })

    it('persists changes', async () => {
      const useCanvasControls = await loadHook()
      const { showCanvasControls } = useCanvasControls()

      showCanvasControls.value = false
      await nextTick()
      expect(localStorage.getItem(KEY)).toBe('false')

      showCanvasControls.value = true
      await nextTick()
      expect(localStorage.getItem(KEY)).toBe('true')
    })

    it('is shared between callers', async () => {
      const useCanvasControls = await loadHook()
      useCanvasControls().showCanvasControls.value = false
      expect(useCanvasControls().showCanvasControls.value).toBe(false)
    })
  })

  describe('bleed and safe lines', () => {
    it('toggles the bleed line and only its canvas object', async () => {
      const canvas = makeCanvas()
      h.canvas = canvas
      const { showClip, toggleBleedLine } = (await loadHook())()

      toggleBleedLine()

      expect(showClip.value).toBe(true)
      expect(canvas.objects.map((item) => item.visible)).toEqual([true, false, true])
      expect(canvas.renderAll).toHaveBeenCalledTimes(1)

      toggleBleedLine()
      expect(showClip.value).toBe(false)
      expect(canvas.objects.map((item) => item.visible)).toEqual([false, false, true])
    })

    it('toggles the safe line and only its canvas object', async () => {
      const canvas = makeCanvas()
      h.canvas = canvas
      const { showSafe, toggleSafeLine } = (await loadHook())()

      toggleSafeLine()

      expect(showSafe.value).toBe(true)
      expect(canvas.objects.map((item) => item.visible)).toEqual([false, true, true])
    })

    it('still flips the setting before a canvas exists', async () => {
      const { showClip, toggleBleedLine } = (await loadHook())()
      expect(() => toggleBleedLine()).not.toThrow()
      expect(showClip.value).toBe(true)
    })
  })

  describe('pan', () => {
    it('toggles the space-key pan state that drives canvas dragging', async () => {
      const { useKeyboardStore } = await import('@/store')
      const { isPanning, togglePan } = (await loadHook())()

      expect(isPanning.value).toBe(false)

      togglePan()
      expect(isPanning.value).toBe(true)
      expect(useKeyboardStore().spaceKeyState).toBe(true)

      togglePan()
      expect(isPanning.value).toBe(false)
      expect(useKeyboardStore().spaceKeyState).toBe(false)
    })
  })
})
