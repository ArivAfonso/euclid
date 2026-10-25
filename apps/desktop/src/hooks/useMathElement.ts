import { MathFormula } from '@/extension/object/Math'
import { propertiesToInclude } from '@/configs/canvas'
import { useTemplatesStore } from '@/store'
import { SnapshotType } from '@/types/history'
import type { MathStyle } from '@/utils/math/types'
import useCanvas from '@/views/Canvas/useCanvas'
import useHistorySnapshot from './useHistorySnapshot'

/** Find an object on the current page by id (also inside groups). */
export const findObject = (id: string | null | undefined): any => {
  if (!id) return null
  const [canvas] = useCanvas()
  if (!canvas) return null
  const search = (objects: any[]): any => {
    for (const obj of objects) {
      if (obj?.id === id) return obj
      if (Array.isArray(obj?._objects)) {
        const found = search(obj._objects)
        if (found) return found
      }
    }
    return null
  }
  return search(canvas.getObjects())
}

export const findMath = (id: string | null | undefined): MathFormula | null => {
  const obj = findObject(id)
  return obj instanceof MathFormula ? obj : null
}

/**
 * Record a formula edit in the history. The active formula goes through the
 * regular object:modified flow; otherwise its page-level object is snapshotted.
 */
export const commitMathChange = (formula: MathFormula) => {
  const [canvas] = useCanvas()
  if (!canvas) return
  formula.setCoords()
  canvas.requestRenderAll()
  if (canvas.getActiveObject() === formula) {
    canvas.fire('object:modified', { target: formula } as any)
    return
  }
  let top: any = formula
  while (top.group && top.group !== canvas) top = top.group
  const index = canvas._objects.indexOf(top)
  if (index === -1) return
  const { addHistorySnapshot } = useHistorySnapshot()
  addHistorySnapshot({
    type: SnapshotType.MODIFY,
    index,
    target: top.toObject(propertiesToInclude),
    tid: useTemplatesStore().templateId,
  })
}

/** Apply new LaTeX and / or style to a formula and record it. */
export const applyMath = (formula: MathFormula, patch: { expression?: string; style?: Partial<MathStyle> }, record = true) => {
  formula.setMath(patch)
  const [canvas] = useCanvas()
  canvas?.requestRenderAll()
  if (record) commitMathChange(formula)
}
