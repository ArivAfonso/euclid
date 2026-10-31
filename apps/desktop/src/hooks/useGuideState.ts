import { ref, watch } from 'vue'

/**
 * Guide settings shared by the title bar, settings modal, guides panel,
 * ruler and snapping. Kept free of canvas imports so low-level canvas
 * modules can read it.
 */

const readFlag = (key: string, fallback: boolean) => {
  try {
    const value = localStorage.getItem(key)
    return value === null ? fallback : value === 'true'
  } catch {
    return fallback
  }
}

const persisted = (key: string, fallback: boolean) => {
  const flag = ref(readFlag(key, fallback))
  watch(flag, (value) => {
    try {
      localStorage.setItem(key, String(value))
    } catch {
      // Storage unavailable: the setting just lasts for this session
    }
  })
  return flag
}

const showGuides = persisted('showGuides', true)
const lockGuides = persisted('lockGuides', false)
const snapToGuides = persisted('snapToGuides', true)
const snapToGrid = persisted('snapToGrid', false)
const guidesPanelOpen = ref(false)

/** Visibility and interactivity every guide object should have */
const guideObjectState = () => ({
  visible: showGuides.value,
  evented: !lockGuides.value,
})

export default function useGuideState() {
  return {
    showGuides,
    lockGuides,
    snapToGuides,
    snapToGrid,
    guidesPanelOpen,
    guideObjectState,
  }
}
