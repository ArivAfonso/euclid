import useCanvas from '@/views/Canvas/useCanvas'
import { useTemplatesStore } from '@/store'
import { WorkSpaceDrawType } from '@/configs/canvas'
import { SnapshotType } from '@/types/history'
import type { FabricCanvas } from '@/app/fabricCanvas'
import {
  ReferenceLine,
  addGuide,
  applyGuideState,
  getReferenceLines,
  readGuides,
} from '@/extension/object/ReferenceLine'
import { withoutDuplicates, type GuideAxis, type GuideBounds, type GuideSpec } from '@/utils/guidePresets'
import useGuideState from './useGuideState'
import useHistorySnapshot from './useHistorySnapshot'

export type GuideTarget = 'artboard' | 'selection'

export interface GuideRow {
  line: ReferenceLine
  axis: GuideAxis
  position: number
}

/** Fired on the canvas after guides change from the panel, so the project is marked unsaved */
export const GUIDES_CHANGED_EVENT = 'guides:changed'

const GUIDES_SNAPSHOT_ID = 'guides'

/** Guide actions shared by the guides panel, title bar, settings and hotkeys */
export default function useGuides() {
  const state = useGuideState()
  const templatesStore = useTemplatesStore()
  const { addHistorySnapshot } = useHistorySnapshot()

  const getCanvas = (): FabricCanvas | undefined => {
    const [canvas] = useCanvas()
    return canvas ?? undefined
  }

  /**
   * Runs a guide change as one undo step: the page's guide list is recorded
   * before and after, and the page data is synced for saving.
   */
  const changeGuides = (mutate: (canvas: FabricCanvas) => void) => {
    const canvas = getCanvas()
    if (!canvas) return
    const before = readGuides(canvas)
    mutate(canvas)
    const after = readGuides(canvas)
    if (JSON.stringify(before) === JSON.stringify(after)) return

    canvas.requestRenderAll()
    templatesStore.syncCanvasToTemplate()
    addHistorySnapshot({
      type: SnapshotType.GUIDES,
      index: -1,
      target: { id: GUIDES_SNAPSHOT_ID, guides: after } as any,
      transform: { original: { guides: before } } as any,
      tid: templatesStore.templateId,
    })
    canvas.fire(GUIDES_CHANGED_EVENT as any)
  }

  /** Bounds (in scene px) that presets are applied to */
  const getTargetBounds = (target: GuideTarget): GuideBounds | undefined => {
    const canvas = getCanvas()
    if (!canvas) return
    if (target === 'artboard') {
      const page = canvas.getObjects().find((item) => item.id === WorkSpaceDrawType)
      if (!page) return
      return { left: page.left, top: page.top, width: page.width * page.scaleX, height: page.height * page.scaleY }
    }
    const active = canvas.getActiveObject()
    if (!active || active instanceof ReferenceLine) return
    const { left, top, width, height } = active.getBoundingRect()
    return { left, top, width, height }
  }

  /** Guides on the current page: vertical ones first, each axis left-to-right / top-to-bottom */
  const listGuides = (): GuideRow[] => {
    const canvas = getCanvas()
    if (!canvas) return []
    return getReferenceLines(canvas)
      .map((line): GuideRow => ({
        line,
        axis: line.isHorizontal() ? 'horizontal' : 'vertical',
        position: line.getPosition(),
      }))
      .sort((a, b) => (a.axis === b.axis ? a.position - b.position : a.axis === 'vertical' ? -1 : 1))
  }

  /** Re-applies the guide settings; a guide that can no longer be used is deselected */
  const refreshGuideState = () => {
    const canvas = getCanvas()
    if (!canvas) return
    applyGuideState(canvas)
    if (canvas.getActiveObject() instanceof ReferenceLine) canvas.discardActiveObject()
    canvas.requestRenderAll()
  }

  const setShowGuides = (value: boolean) => {
    state.showGuides.value = value
    refreshGuideState()
  }

  const setLockGuides = (value: boolean) => {
    state.lockGuides.value = value
    refreshGuideState()
  }

  /**
   * Adds guides, skipping ones that already exist. Hidden guides are shown
   * so the result is visible. Returns how many guides were added.
   */
  const addGuides = (guides: GuideSpec[]) => {
    const canvas = getCanvas()
    if (!canvas) return 0
    const added = withoutDuplicates(guides, readGuides(canvas))
    if (!added.length) return 0
    if (!state.showGuides.value) setShowGuides(true)
    changeGuides((target) => added.forEach((guide) => addGuide(target, guide)))
    return added.length
  }

  const moveGuide = (line: ReferenceLine, position: number) => {
    changeGuides(() => line.setPosition(position))
  }

  const removeGuide = (line: ReferenceLine) => {
    changeGuides((canvas) => canvas.remove(line))
  }

  const clearGuides = () => {
    changeGuides((canvas) => canvas.remove(...getReferenceLines(canvas)))
  }

  return {
    ...state,
    getTargetBounds,
    listGuides,
    setShowGuides,
    setLockGuides,
    addGuides,
    moveGuide,
    removeGuide,
    clearGuides,
  }
}
