import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { effectScope, nextTick } from 'vue'
import { useSnapshotStore } from '@/store'
import { SAVING_MIN_MS, useSaveIndicator } from '../useSaveIndicator'

describe('useSaveIndicator', () => {
  let scope: ReturnType<typeof effectScope>
  let indicator: ReturnType<typeof useSaveIndicator>['indicator']
  let saveNow: ReturnType<typeof useSaveIndicator>['saveNow']
  let store: ReturnType<typeof useSnapshotStore>

  const setStatus = async (status: typeof store.saveStatus) => {
    store.saveStatus = status
    await nextTick()
  }

  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'Date', 'performance'] })
    setActivePinia(createPinia())
    store = useSnapshotStore()
    scope = effectScope()
    scope.run(() => ({ indicator, saveNow } = useSaveIndicator()))
  })

  afterEach(() => {
    scope.stop()
    vi.useRealTimers()
  })

  it('shows nothing without an open project', () => {
    expect(indicator.value.status).toBe('none')
  })

  it('says saved, with the time of the last save as its hover text', async () => {
    store.savedAt = new Date(2026, 0, 1, 14, 5).getTime()
    await setStatus('saved')
    expect(indicator.value.label).toBe('Saved')
    expect(indicator.value.actionable).toBe(false)
    expect(indicator.value.title).toMatch(/All changes saved · /)
  })

  it('keeps "Saving…" up for a moment even when the write is over in a few milliseconds', async () => {
    await setStatus('saved')
    await setStatus('saving')
    expect(indicator.value.label).toBe('Saving…')

    vi.advanceTimersByTime(5)
    await setStatus('saved')
    expect(indicator.value.label).toBe('Saving…')

    vi.advanceTimersByTime(SAVING_MIN_MS)
    expect(indicator.value.label).toBe('Saved')
  })

  it('shows "Saved" at once when "Saving…" has already been up long enough', async () => {
    await setStatus('saving')
    vi.advanceTimersByTime(SAVING_MIN_MS + 50)
    await setStatus('saved')
    expect(indicator.value.label).toBe('Saved')
  })

  it('does not hold back a failure or a change that is waiting', async () => {
    await setStatus('saving')
    await setStatus('failed')
    expect(indicator.value.label).toBe('Couldn’t save')
    expect(indicator.value.actionable).toBe(true)

    await setStatus('saving')
    await setStatus('pending')
    expect(indicator.value.label).toBe('Unsaved changes')
    expect(indicator.value.actionable).toBe(true)
  })

  it('explains an unsaved change by the autosave setting', async () => {
    store.autosave = true
    await setStatus('pending')
    expect(indicator.value.title).toMatch(/as soon as you finish/)
    store.autosave = false
    expect(indicator.value.title).toMatch(/Autosave is off/)
  })

  it('saves through the store when asked', () => {
    const save = vi.spyOn(store, 'saveNow').mockResolvedValue(true)
    saveNow()
    expect(save).toHaveBeenCalledOnce()
  })
})
