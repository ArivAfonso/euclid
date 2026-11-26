import { defineStore } from 'pinia'
import { ref } from 'vue'

/**
 * The first-run tour comes in two parts, one per page: the projects page,
 * then the editor once the user opens a project.
 */
export const TOUR_PARTS = ['projects', 'editor'] as const
export type TourPart = (typeof TOUR_PARTS)[number]

/** Set once the whole tour is over: both parts finished, or the user skipped it */
const ONBOARDING_KEY = 'euclid_onboarding_completed'
const partKey = (part: TourPart) => `euclid_onboarding_${part}_done`

function readFlag(key: string): boolean {
  try {
    return localStorage.getItem(key) === 'true'
  } catch {
    return false
  }
}

function writeFlag(key: string, value: boolean) {
  try {
    if (value) localStorage.setItem(key, 'true')
    else localStorage.removeItem(key)
  } catch {
    // Storage unavailable: the tour just won't remember
  }
}

export const useOnboardingStore = defineStore('onboarding', () => {
  /**
   * Refs (not computeds) kept in sync with localStorage by hand:
   * localStorage.getItem() is not a reactive dependency.
   */
  const hasCompletedOnboarding = ref(readFlag(ONBOARDING_KEY))
  const finishedParts = ref<TourPart[]>(TOUR_PARTS.filter((part) => readFlag(partKey(part))))

  /** Bumped by Help → Show Tour, so a page that's already open can start its part again */
  const replayRequest = ref(0)

  /** Whether `part` should run when its page opens */
  function isTourDue(part: TourPart): boolean {
    return !hasCompletedOnboarding.value && !finishedParts.value.includes(part)
  }

  /** The user reached the end of one part; the tour is over once every part is */
  function finishTourPart(part: TourPart) {
    if (!finishedParts.value.includes(part)) {
      finishedParts.value = [...finishedParts.value, part]
      writeFlag(partKey(part), true)
    }
    if (TOUR_PARTS.every((each) => finishedParts.value.includes(each))) completeOnboarding()
  }

  /** Ends the whole tour, e.g. when the user skips it. It stays off until replayed. */
  function completeOnboarding() {
    hasCompletedOnboarding.value = true
    writeFlag(ONBOARDING_KEY, true)
  }

  /** Forgets all progress, so every part runs again */
  function resetOnboarding() {
    hasCompletedOnboarding.value = false
    finishedParts.value = []
    writeFlag(ONBOARDING_KEY, false)
    TOUR_PARTS.forEach((part) => writeFlag(partKey(part), false))
  }

  /** Help → Show Tour: start over from the first part */
  function replayOnboarding() {
    resetOnboarding()
    replayRequest.value++
  }

  return {
    hasCompletedOnboarding,
    finishedParts,
    replayRequest,
    isTourDue,
    finishTourPart,
    completeOnboarding,
    resetOnboarding,
    replayOnboarding,
  }
})
