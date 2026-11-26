import { computed, onScopeDispose, ref, watch } from 'vue'
import { storeToRefs } from 'pinia'
import { useSnapshotStore, type SaveStatus } from '@/store/modules/snapshot'
import { isMac } from '@/platform/env'

/** A write takes a few milliseconds; "Saving…" stays up this long so it can be read */
export const SAVING_MIN_MS = 700

export interface SaveIndicator {
  status: SaveStatus
  label: string
  /** Hover text: what the state means, and what clicking does */
  title: string
  /** The indicator can be clicked to save now (changes waiting, or a failed save) */
  actionable: boolean
}

const clock = (time: number) => new Date(time).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })

/**
 * What the editor's bottom bar says about saving, from the history store's
 * save status. "Saved" is held back until "Saving…" has been visible for
 * SAVING_MIN_MS, so a save that's over in a few milliseconds still registers
 * instead of flickering.
 */
export const useSaveIndicator = () => {
  const store = useSnapshotStore()
  const { saveStatus, savedAt, autosave } = storeToRefs(store)

  const shown = ref<SaveStatus>(saveStatus.value)
  let savingSince = 0
  let hold: ReturnType<typeof setTimeout> | undefined

  watch(saveStatus, (next) => {
    clearTimeout(hold)
    if (next === 'saving') {
      if (shown.value !== 'saving') savingSince = performance.now()
      shown.value = 'saving'
      return
    }
    const remaining = SAVING_MIN_MS - (performance.now() - savingSince)
    if (shown.value === 'saving' && next === 'saved' && remaining > 0) {
      hold = setTimeout(() => { shown.value = saveStatus.value }, remaining)
      return
    }
    shown.value = next
  })
  onScopeDispose(() => clearTimeout(hold))

  const indicator = computed<SaveIndicator>(() => {
    const status = shown.value
    const shortcut = isMac ? '⌘S' : 'Ctrl+S'
    switch (status) {
      case 'saving':
        return { status, label: 'Saving…', title: 'Saving your changes', actionable: false }
      case 'pending':
        return autosave.value
          ? { status, label: 'Unsaved changes', title: 'Saved as soon as you finish editing. Click to save now.', actionable: true }
          : { status, label: 'Unsaved changes', title: `Autosave is off. Click or press ${shortcut} to save.`, actionable: true }
      case 'failed':
        return { status, label: 'Couldn’t save', title: 'Storage is full, so your latest changes are not saved. Delete a project you no longer need, then click to try again.', actionable: true }
      case 'saved':
        return {
          status,
          label: 'Saved',
          title: savedAt.value ? `All changes saved · ${clock(savedAt.value)}` : 'All changes saved',
          actionable: false,
        }
      default:
        return { status: 'none', label: '', title: '', actionable: false }
    }
  })

  /** Save now (also tries a failed save again) */
  const saveNow = () => store.saveNow()

  return { indicator, saveNow }
}
