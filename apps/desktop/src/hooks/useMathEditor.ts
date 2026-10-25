import { reactive } from 'vue'
import type { MathFormula } from '@/extension/object/Math'
import type { MathDraft } from '@/utils/math/types'
import type { MathFrame } from '@/utils/math/paint'
import { normalizeMathStyle } from '@/utils/math/style'
import useHandleCreate from './useHandleCreate'

interface MathEditorState {
  open: boolean
  mode: 'create' | 'edit'
  /** Formula being edited (edit mode). */
  mathId: string | null
  /** An old picture-only formula the new one takes the place of (create mode). */
  replaceId: string | null
  /** What the editor starts from; it works on its own copy. */
  draft: MathDraft | null
  /** The edited formula's border, so the preview matches the page. */
  frame: MathFrame | null
  /** Bumped on every open so the editor re-initialises. */
  session: number
}

const state = reactive<MathEditorState>({
  open: false,
  mode: 'create',
  mathId: null,
  replaceId: null,
  draft: null,
  frame: null,
  session: 0,
})

export const DEFAULT_EXPRESSION = 'E = mc^2'

/** The one formula editor dialog, shared by the left module and the right panel. */
export default function useMathEditor() {
  const openCreate = (opts: { expression?: string; replaceId?: string } = {}) => {
    const { defaultMathFontSize } = useHandleCreate()
    state.mode = 'create'
    state.mathId = null
    state.replaceId = opts.replaceId ?? null
    state.draft = { expression: opts.expression ?? DEFAULT_EXPRESSION, style: normalizeMathStyle({ fontSize: defaultMathFontSize() }) }
    state.frame = null
    state.session++
    state.open = true
  }

  const openEdit = (formula: MathFormula) => {
    state.mode = 'edit'
    state.mathId = (formula as any).id ?? null
    state.replaceId = null
    state.draft = { expression: formula.mathExpression, style: { ...formula.mathStyle } }
    state.frame = formula.stroke && formula.strokeWidth > 0
      ? { stroke: String(formula.stroke), strokeWidth: formula.strokeWidth, lineJoin: formula.strokeLineJoin }
      : null
    state.session++
    state.open = true
  }

  const close = () => {
    state.open = false
  }

  return { state, openCreate, openEdit, close }
}
