<template>
  <Dialog :open="state.open" @update:open="(v) => !v && requestClose()">
    <CrispDialogContent
      class="flex flex-col overflow-hidden p-0"
      :max-width="1480"
      :width-ratio="0.96"
      :max-height="860"
      :height-ratio="0.86"
      @interact-outside="(e: Event) => e.preventDefault()"
      @escape-key-down="onEscape"
      @open-auto-focus="onOpenFocus"
    >
     <!-- Listeners on DialogContent itself don't attach (it renders a portal), so keys are caught here. -->
     <div class="flex h-full min-h-0 flex-col" @keydown="onKeydown">
      <!-- Header -->
      <div class="flex items-center gap-3 border-b border-prop-divider px-4 py-2.5 pr-12">
        <div class="min-w-0 flex-1">
          <DialogTitle>
            {{ state.mode === 'edit' ? 'Edit formula' : 'New formula' }}
          </DialogTitle>
          <DialogDescription>
            Write LaTeX or start from the library and symbols, then style it. The preview is exactly what goes on the page.
          </DialogDescription>
        </div>
        <span
          role="status"
          class="shrink-0 rounded-[5px] px-1.5 py-0.5 text-[11px] leading-4 select-none"
          :class="error ? 'bg-red-500/10 text-red-500' : 'bg-prop-box text-prop-label'"
        >{{ statusLabel }}</span>
      </div>

      <!-- Body: three panes, each under a 40px bar like the sidebars' panels -->
      <div class="grid min-h-0 flex-1 grid-cols-[264px_minmax(0,1fr)_minmax(360px,34%)]">
        <!-- Library -->
        <div class="flex min-h-0 flex-col border-r border-prop-divider">
          <div :class="PANEL_BAR_CLASS">
            <h3 class="text-[11px] font-semibold text-prop-title select-none">Library</h3>
          </div>
          <MathLibrary class="min-h-0 flex-1 p-3" :model-value="draft.expression" @pick="useTemplate" />
        </div>

        <!-- Formula & style -->
        <div class="flex min-h-0 min-w-0 flex-col">
          <div :class="PANEL_BAR_CLASS" role="tablist" aria-label="Formula editor">
            <button
              v-for="t in TABS"
              :key="t.value"
              type="button"
              role="tab"
              :class="TAB_CLASS"
              :aria-selected="tab === t.value"
              :data-active="tab === t.value || undefined"
              @click="tab = t.value"
            >{{ t.label }}</button>
          </div>
          <div class="min-h-0 flex-1 overflow-y-auto">
            <!-- v-show: the textarea keeps its caret and scroll while on the Style tab -->
            <div v-show="tab === 'formula'">
              <SettingsCard title="LaTeX">
                <template #action>
                  <button type="button" :class="ICON_BUTTON_CLASS" title="Undo (Ctrl+Z)" aria-label="Undo" :disabled="!past.length" @click="undo"><Undo2 /></button>
                  <button type="button" :class="ICON_BUTTON_CLASS" title="Redo (Ctrl+Shift+Z)" aria-label="Redo" :disabled="!future.length" @click="redo"><Redo2 /></button>
                  <button type="button" :class="ICON_BUTTON_CLASS" class="pr-1.5" title="Clear the LaTeX" :disabled="!draft.expression" @click="clearExpression"><Eraser />Clear</button>
                </template>
                <textarea
                  ref="input"
                  :value="draft.expression"
                  spellcheck="false"
                  autocomplete="off"
                  placeholder="e.g. x = \frac{-b \pm \sqrt{b^2 - 4ac}}{2a}"
                  class="block min-h-[132px] w-full resize-y rounded-[5px] border bg-prop-box px-2.5 py-2 font-mono text-[12px] leading-relaxed text-prop-value outline-none transition-colors placeholder:text-prop-dim focus:bg-transparent"
                  :class="error ? 'border-red-500/60 focus:border-red-500' : 'border-transparent hover:border-prop-border focus:border-prop-border-strong'"
                  @input="onInput"
                ></textarea>
                <p v-if="error" class="flex items-start gap-1.5 text-[11px] leading-4 text-red-500">
                  <AlertCircle class="mt-0.5 h-3 w-3 shrink-0 stroke-[1.5]" />{{ error }}
                </p>
                <p v-else :class="HINT_CLASS">
                  Start a new line with <kbd :class="KBD_CLASS">\\</kbd>; put <kbd :class="KBD_CLASS">&amp;</kbd> where lines should line up.
                  <kbd :class="KBD_CLASS">Ctrl</kbd>+<kbd :class="KBD_CLASS">Enter</kbd> applies.
                </p>
              </SettingsCard>
              <SettingsCard title="Symbols">
                <MathSymbolPalette @insert="insert" />
              </SettingsCard>
            </div>
            <MathSettings v-show="tab === 'style'" :math-style="draft.style" @update:style="setStyle" />
          </div>
        </div>

        <!-- Preview -->
        <div class="flex min-h-0 flex-col border-l border-prop-divider">
          <div :class="PANEL_BAR_CLASS" class="justify-between">
            <h3 class="text-[11px] font-semibold text-prop-title select-none">Preview</h3>
            <div class="flex items-center gap-1.5">
              <div :class="SEGMENTED_CLASS" role="radiogroup" aria-label="Preview backdrop">
                <button
                  v-for="b in BACKDROPS"
                  :key="b.value"
                  type="button"
                  role="radio"
                  :class="SEGMENT_CLASS"
                  class="w-7"
                  :title="b.label"
                  :aria-label="b.label"
                  :aria-checked="backdrop === b.value"
                  :data-active="backdrop === b.value || undefined"
                  @click="backdrop = b.value"
                >
                  <span class="h-3 w-3 shrink-0 rounded-[3px] shadow-[inset_0_0_0_1px_rgba(0,0,0,0.14)] dark:shadow-[inset_0_0_0_1px_rgba(255,255,255,0.2)]" :class="b.class" />
                </button>
              </div>
              <div :class="SEGMENTED_CLASS" role="radiogroup" aria-label="Preview zoom">
                <button
                  v-for="z in ZOOMS"
                  :key="z.value"
                  type="button"
                  role="radio"
                  :class="SEGMENT_CLASS"
                  class="px-2"
                  :title="z.title"
                  :aria-checked="zoom === z.value"
                  :data-active="zoom === z.value || undefined"
                  @click="zoom = z.value"
                >{{ z.label }}</button>
              </div>
            </div>
          </div>
          <div class="min-h-0 flex-1 p-3">
            <MathPreview :layout="shownLayout" :math-style="draft.style" :frame="state.frame" :zoom="zoom" :backdrop="backdrop" :dimmed="!!error && shownLayout !== result.layout" />
          </div>
          <p class="px-3 pb-2.5 text-right font-mono text-[10px] tabular-nums text-prop-label">{{ boxSize.width }} × {{ boxSize.height }} px on the page</p>
        </div>
      </div>

      <!-- Footer -->
      <div class="flex items-center justify-end gap-2 border-t border-prop-divider px-4 py-2.5">
        <Button variant="outline" class="h-7 rounded-[5px] border-prop-border bg-transparent px-3 text-[11px] hover:bg-prop-hover" @click="requestClose">Cancel</Button>
        <Button :class="cn('h-7 rounded-[5px] px-3 text-[11px]', RED_FILL_CLASS)" :disabled="!canApply" @click="apply">
          {{ state.mode === 'edit' ? 'Update formula' : 'Add formula to page' }}
        </Button>
      </div>
     </div>
    </CrispDialogContent>
  </Dialog>

  <ConfirmDialog
    ref="confirmDiscard"
    title="Discard your changes?"
    description="The formula and style you changed in this editor will be lost."
    confirm-text="Discard"
    cancel-text="Keep editing"
    variant="destructive"
    @confirm="close"
  />
</template>

<script lang="ts" setup>
import { computed, nextTick, onBeforeUnmount, onMounted, ref, shallowRef, watch } from 'vue'
import { AlertCircle, Eraser, Redo2, Undo2 } from 'lucide-vue-next'
import { Button } from '@/components/ui/button'
import { Dialog, DialogDescription, DialogTitle } from '@/components/ui/dialog'
import { toast } from '@/components/ui/toast'
import {
  HINT_CLASS, ICON_BUTTON_CLASS, KBD_CLASS, PANEL_BAR_CLASS, RED_FILL_CLASS, SEGMENTED_CLASS, SEGMENT_CLASS, TAB_CLASS,
  provideCompactPanel,
} from '@/components/PropertyPanel'
import { cn } from '@/lib/utils'
import ConfirmDialog from '@/components/ConfirmDialog.vue'
import CrispDialogContent from '@/components/ChartEditor/CrispDialogContent.vue'
import SettingsCard from '@/components/ChartEditor/SettingsCard.vue'
import useMathEditor, { DEFAULT_EXPRESSION } from '@/hooks/useMathEditor'
import useHandleCreate from '@/hooks/useHandleCreate'
import useHandleElement from '@/hooks/useHandleElement'
import { applyMath, findMath, findObject } from '@/hooks/useMathElement'
import { MATH_EDIT_EVENT } from '@/extension/object/Math'
import type { MathDraft, MathStyle } from '@/utils/math/types'
import { DEFAULT_MATH_STYLE } from '@/utils/math/style'
import { insertSnippet, lineCount } from '@/utils/math/latex'
import { EMPTY_LAYOUT, ensureMathEngine, layoutMath, mathEngineReady } from '@/utils/math/layout'
import { mathBoxSize } from '@/utils/math/paint'
import MathLibrary from './MathLibrary.vue'
import MathPreview, { type PreviewBackdrop } from './MathPreview.vue'
import MathSettings from './MathSettings.vue'
import MathSymbolPalette from './MathSymbolPalette.vue'

const { state, close, openEdit } = useMathEditor()
const { createMathElement } = useHandleCreate()
const { deleteElement } = useHandleElement()

// The cards, fields and dropdowns in here take the property sidebar's look (flat sections, filled fields)
provideCompactPanel()

const TABS = [
  { value: 'formula', label: 'Formula' },
  { value: 'style', label: 'Style' },
] as const

const BACKDROPS: { value: PreviewBackdrop; label: string; class: string }[] = [
  { value: 'checker', label: 'Transparent', class: 'math-backdrop-checker' },
  { value: 'light', label: 'Light page', class: 'bg-white' },
  { value: 'dark', label: 'Dark page', class: 'bg-neutral-900' },
]
const ZOOMS: { value: 'fit' | 'actual'; label: string; title: string }[] = [
  { value: 'fit', label: 'Fit', title: 'Fit the preview' },
  { value: 'actual', label: '100%', title: 'Size on the page' },
]

const draft = ref<MathDraft>({ expression: DEFAULT_EXPRESSION, style: { ...DEFAULT_MATH_STYLE } })
const tab = ref<'formula' | 'style'>('formula')
const zoom = ref<'fit' | 'actual'>('fit')
const backdrop = ref<PreviewBackdrop>('checker')
const applying = ref(false)
const input = ref<HTMLTextAreaElement | null>(null)
const confirmDiscard = ref<InstanceType<typeof ConfirmDialog> | null>(null)
const baseline = ref('')
const engineReady = ref(mathEngineReady())

const snapshot = () => JSON.stringify(draft.value)
const dirty = computed(() => snapshot() !== baseline.value)

// ─── Layout (synchronous and cached once KaTeX has loaded) ───

const result = computed(() => engineReady.value
  ? layoutMath(draft.value.expression, draft.value.style)
  : { layout: EMPTY_LAYOUT, error: null })
const error = computed(() => (draft.value.expression.trim() ? result.value.error : null))
/** The last formula that parsed: shown (faded) while the LaTeX has an error. */
const lastGood = shallowRef(EMPTY_LAYOUT)
watch(result, (r) => {
  if (!r.error && r.layout.items.length) lastGood.value = r.layout
}, { immediate: true })
const shownLayout = computed(() => (error.value && lastGood.value.items.length ? lastGood.value : result.value.layout))
const boxSize = computed(() => {
  const { width, height } = mathBoxSize(shownLayout.value, draft.value.style)
  return { width: Math.round(width), height: Math.round(height) }
})
const lines = computed(() => lineCount(draft.value.expression))
const statusLabel = computed(() => {
  if (error.value) return 'Check the LaTeX'
  const mode = draft.value.style.display ? 'Display' : 'Inline'
  return lines.value > 1 ? `${mode} · ${lines.value} lines` : mode
})
const canApply = computed(() => engineReady.value && !!draft.value.expression.trim() && !error.value && !applying.value)

// ─── Undo history (LaTeX and style together) ───

const past = ref<MathDraft[]>([])
const future = ref<MathDraft[]>([])
let lastLive = 0

/** Record and apply a change; a run of typing / dragging is one undo step. */
const update = (next: MathDraft, live = false) => {
  const now = Date.now()
  if (!(live && now - lastLive < 800)) {
    past.value.push(draft.value)
    if (past.value.length > 200) past.value.shift()
  }
  lastLive = live ? now : 0
  future.value = []
  draft.value = next
}

const undo = () => {
  const prev = past.value.pop()
  if (!prev) return
  future.value.push(draft.value)
  draft.value = prev
  lastLive = 0
}

const redo = () => {
  const next = future.value.pop()
  if (!next) return
  past.value.push(draft.value)
  draft.value = next
  lastLive = 0
}

// ─── Open / close ───

watch(() => state.session, async () => {
  if (!state.draft) return
  draft.value = { expression: state.draft.expression, style: { ...state.draft.style } }
  past.value = []
  future.value = []
  lastLive = 0
  tab.value = 'formula'
  lastGood.value = EMPTY_LAYOUT
  baseline.value = snapshot()
  if (!engineReady.value) {
    try {
      await ensureMathEngine()
      engineReady.value = true
    } catch (err) {
      console.error('Formula engine failed to load:', err)
      toast({ title: 'Couldn’t load the formula engine', description: 'Close the editor and try again.', variant: 'destructive' })
    }
  }
})

/** Start in the LaTeX box: a new formula's sample is selected so typing replaces it. */
const onOpenFocus = (e: Event) => {
  e.preventDefault()
  nextTick(() => {
    const el = input.value
    if (!el) return
    el.focus()
    if (state.mode === 'create') el.select()
    else el.setSelectionRange(el.value.length, el.value.length)
  })
}

const requestClose = () => {
  if (dirty.value) confirmDiscard.value?.open()
  else close()
}

const onEscape = (e: KeyboardEvent) => {
  if (dirty.value) {
    e.preventDefault()
    confirmDiscard.value?.open()
  }
}

/** Keys pressed in the editor must not reach the canvas shortcuts (Delete would delete the formula). */
const onKeydown = (e: KeyboardEvent) => {
  if (e.key === 'Escape') return
  e.stopPropagation()
  const mod = e.ctrlKey || e.metaKey
  if (!mod || e.altKey) return
  if (e.key === 'Enter') {
    e.preventDefault()
    apply()
    return
  }
  // Number boxes keep their own undo; everywhere else undo walks the editor's history.
  if ((e.target as HTMLElement | null)?.tagName === 'INPUT') return
  const key = e.key.toLowerCase()
  if (key === 'z') {
    e.preventDefault()
    if (e.shiftKey) redo()
    else undo()
  } else if (key === 'y') {
    e.preventDefault()
    redo()
  }
}

// Double-clicking a formula on the canvas opens it here.
const onMathEdit = (e: Event) => {
  const id = (e as CustomEvent<{ id?: string }>).detail?.id
  const formula = findMath(id)
  if (formula && !state.open) openEdit(formula)
}
onMounted(() => window.addEventListener(MATH_EDIT_EVENT, onMathEdit))
onBeforeUnmount(() => window.removeEventListener(MATH_EDIT_EVENT, onMathEdit))

// ─── Editing ───

const onInput = (e: Event) => {
  update({ ...draft.value, expression: (e.target as HTMLTextAreaElement).value }, true)
}

const focusInput = (start: number, end = start) => {
  nextTick(() => {
    const el = input.value
    if (!el) return
    el.focus()
    el.setSelectionRange(start, end)
  })
}

/** Insert a symbol / structure at the caret (wrapping the selection where it has a slot). */
const insert = (snippet: string) => {
  const el = input.value
  const text = draft.value.expression
  const start = el ? el.selectionStart : text.length
  const end = el ? el.selectionEnd : text.length
  const next = insertSnippet(text, start, end, snippet)
  update({ ...draft.value, expression: next.text })
  focusInput(next.selectionStart, next.selectionEnd)
}

const useTemplate = (latex: string) => {
  if (latex === draft.value.expression) return
  update({ ...draft.value, expression: latex })
  tab.value = 'formula'
  focusInput(latex.length)
}

const clearExpression = () => {
  update({ ...draft.value, expression: '' })
  focusInput(0)
}

const setStyle = (style: MathStyle, live: boolean) => update({ ...draft.value, style }, live)

// ─── Apply ───

const apply = async () => {
  if (!canApply.value) return
  applying.value = true
  try {
    const expression = draft.value.expression.trim()
    const style = { ...draft.value.style }
    if (state.mode === 'create') {
      // Replacing an old picture-only formula: the new one takes its place.
      const legacy = state.replaceId ? findObject(state.replaceId) : null
      const at = legacy ? legacy.getCenterPoint() : undefined
      if (legacy) deleteElement(legacy.id)
      await createMathElement(expression, style, at)
    } else {
      const formula = findMath(state.mathId)
      if (!formula) {
        toast({ title: 'Formula not found', description: 'It may have been deleted or moved to another page.', variant: 'destructive' })
        return
      }
      applyMath(formula, { expression, style })
    }
    baseline.value = snapshot()
    close()
  } catch (err) {
    console.error('Applying the formula failed:', err)
    toast({ title: 'Couldn’t add the formula', description: err instanceof Error ? err.message : 'Unknown error', variant: 'destructive' })
  } finally {
    applying.value = false
  }
}
</script>

<style scoped>
.math-backdrop-checker {
  background-color: #fff;
  background-image:
    linear-gradient(45deg, rgba(0, 0, 0, 0.12) 25%, transparent 25%),
    linear-gradient(-45deg, rgba(0, 0, 0, 0.12) 25%, transparent 25%),
    linear-gradient(45deg, transparent 75%, rgba(0, 0, 0, 0.12) 75%),
    linear-gradient(-45deg, transparent 75%, rgba(0, 0, 0, 0.12) 75%);
  background-size: 8px 8px;
  background-position: 0 0, 0 4px, 4px -4px, -4px 0;
}
</style>
