import { ref, watch } from 'vue'
import { storeToRefs } from 'pinia'
import { useFabricStore, useKeyboardStore } from '@/store'
import { WorkSpaceClipType, WorkSpaceSafeType } from '@/configs/canvas'
import type { CanvasElement } from '@/types/canvas'
import useCanvas from '@/views/Canvas/useCanvas'

const SHOW_CANVAS_CONTROLS_KEY = 'showCanvasControls'

const readShowCanvasControls = () => {
  try {
    return localStorage.getItem(SHOW_CANVAS_CONTROLS_KEY) !== 'false'
  } catch {
    return true
  }
}

/** Whether the floating bleed line / pan / safe line buttons are shown over the canvas */
const showCanvasControls = ref(readShowCanvasControls())

watch(showCanvasControls, (value) => {
  try {
    localStorage.setItem(SHOW_CANVAS_CONTROLS_KEY, String(value))
  } catch {
    // Storage unavailable: the setting just lasts for this session
  }
})

/** Bleed line, pan and safe line toggles shared by the floating canvas controls and the header toolbar */
export default function useCanvasControls() {
  const { showClip, showSafe } = storeToRefs(useFabricStore())
  const keyboardStore = useKeyboardStore()
  // Panning is the space-key state: holding space and the pan button both drive it
  const { spaceKeyState: isPanning } = storeToRefs(keyboardStore)

  const syncWorkLines = () => {
    const [canvas] = useCanvas()
    if (!canvas) return
    canvas.getObjects().forEach((item) => {
      const id = (item as CanvasElement).id
      if (id === WorkSpaceClipType) item.set({ visible: showClip.value })
      if (id === WorkSpaceSafeType) item.set({ visible: showSafe.value })
    })
    canvas.renderAll()
  }

  const toggleBleedLine = () => {
    showClip.value = !showClip.value
    syncWorkLines()
  }

  const toggleSafeLine = () => {
    showSafe.value = !showSafe.value
    syncWorkLines()
  }

  const togglePan = () => {
    keyboardStore.setSpaceKeyState(!isPanning.value)
  }

  return {
    showCanvasControls,
    showClip,
    showSafe,
    isPanning,
    toggleBleedLine,
    toggleSafeLine,
    togglePan,
  }
}
