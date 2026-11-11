import { beforeEach, describe, expect, it, vi } from 'vitest'
import { nextTick } from 'vue'

const KEY = 'showBubbleMenu'

/** The setting lives at module level, so each test loads a fresh copy of the hook */
const loadHook = async () => (await import('@/hooks/useBubbleMenu')).default

describe('hooks/useBubbleMenu', () => {
  beforeEach(() => {
    localStorage.clear()
    vi.resetModules()
  })

  it('is on by default', async () => {
    const useBubbleMenu = await loadHook()
    expect(useBubbleMenu().showBubbleMenu.value).toBe(true)
  })

  it('restores a saved off state', async () => {
    localStorage.setItem(KEY, 'false')
    const useBubbleMenu = await loadHook()
    expect(useBubbleMenu().showBubbleMenu.value).toBe(false)
  })

  it('persists changes', async () => {
    const useBubbleMenu = await loadHook()
    const { showBubbleMenu } = useBubbleMenu()

    showBubbleMenu.value = false
    await nextTick()
    expect(localStorage.getItem(KEY)).toBe('false')

    showBubbleMenu.value = true
    await nextTick()
    expect(localStorage.getItem(KEY)).toBe('true')
  })

  it('is shared between the settings dialog and the editor', async () => {
    const useBubbleMenu = await loadHook()
    useBubbleMenu().showBubbleMenu.value = false
    expect(useBubbleMenu().showBubbleMenu.value).toBe(false)
  })
})
