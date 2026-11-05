import { throttle } from 'lodash-es'
import { useSnapshotStore } from '@/store'

export default () => {
  const snapshotStore = useSnapshotStore()

  // Report an edit. History reads the document itself after any input, so
  // this is only needed for changes made without one (async results, etc.).
  const addHistorySnapshot = () => {
    snapshotStore.addSnapshot()
  }

  // Redo
  const redo = throttle(function() {
    snapshotStore.reDo()
  }, 100, { leading: true, trailing: false })

  // Undo
  const undo = throttle(function() {
    snapshotStore.unDo()
  }, 100, { leading: true, trailing: false })

  // Clear
  const clearHistorySnapshot = throttle(function() {
    snapshotStore.clear()
  }, 100, { leading: true, trailing: false })

  return {
    addHistorySnapshot,
    redo,
    undo,
    clearHistorySnapshot,
  }
}
