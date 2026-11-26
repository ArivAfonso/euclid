import { beforeEach, describe, expect, it } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { useOnboardingStore } from '@/store/modules/onboarding'

const ONBOARDING_KEY = 'euclid_onboarding_completed'

describe('store/onboarding', () => {
  beforeEach(() => {
    localStorage.clear()
    setActivePinia(createPinia())
  })

  it('has both parts due when nothing is stored', () => {
    const store = useOnboardingStore()
    expect(store.hasCompletedOnboarding).toBe(false)
    expect(store.isTourDue('projects')).toBe(true)
    expect(store.isTourDue('editor')).toBe(true)
  })

  it('treats the stored completion flag as the whole tour being over', () => {
    localStorage.setItem(ONBOARDING_KEY, 'true')
    const store = useOnboardingStore()
    expect(store.hasCompletedOnboarding).toBe(true)
    expect(store.isTourDue('projects')).toBe(false)
    expect(store.isTourDue('editor')).toBe(false)
  })

  it('keeps the editor part due after the projects part is finished', () => {
    const store = useOnboardingStore()

    store.finishTourPart('projects')

    expect(store.isTourDue('projects')).toBe(false)
    expect(store.isTourDue('editor')).toBe(true)
    expect(store.hasCompletedOnboarding).toBe(false)
    expect(localStorage.getItem(ONBOARDING_KEY)).toBeNull()
  })

  it('remembers a finished part across restarts', () => {
    useOnboardingStore().finishTourPart('projects')

    setActivePinia(createPinia())
    const store = useOnboardingStore()

    expect(store.isTourDue('projects')).toBe(false)
    expect(store.isTourDue('editor')).toBe(true)
  })

  it('completes the tour once every part is finished', () => {
    const store = useOnboardingStore()

    store.finishTourPart('editor')
    store.finishTourPart('projects')

    expect(store.hasCompletedOnboarding).toBe(true)
    expect(localStorage.getItem(ONBOARDING_KEY)).toBe('true')
  })

  it('skipping ends every part and persists', () => {
    const store = useOnboardingStore()

    store.completeOnboarding()

    expect(store.isTourDue('projects')).toBe(false)
    expect(store.isTourDue('editor')).toBe(false)
    expect(localStorage.getItem(ONBOARDING_KEY)).toBe('true')
  })

  it('replaying forgets all progress and signals open pages', () => {
    localStorage.setItem(ONBOARDING_KEY, 'true')
    const store = useOnboardingStore()
    store.finishTourPart('projects')
    const before = store.replayRequest

    store.replayOnboarding()

    expect(store.hasCompletedOnboarding).toBe(false)
    expect(store.isTourDue('projects')).toBe(true)
    expect(store.isTourDue('editor')).toBe(true)
    expect(store.replayRequest).toBe(before + 1)
    expect(localStorage.getItem(ONBOARDING_KEY)).toBeNull()
  })
})
