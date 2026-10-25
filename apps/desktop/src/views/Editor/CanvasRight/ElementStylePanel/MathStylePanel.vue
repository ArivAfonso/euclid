<template>
  <div v-if="formula" class="space-y-3 select-none" @keydown="stopUnlessEscape">
    <!-- v-show, not v-if: rebuilding these on every reselect is slow -->
    <div v-show="isActive">
      <ElementPosition />
    </div>

    <!-- LaTeX & editor -->
    <SettingsCard title="Formula">
      <template #action>
        <Badge :variant="quickError ? 'destructive' : 'secondary'" class="text-[10px] px-1.5 py-0">{{ quickError ? 'Error' : style.display ? 'Display' : 'Inline' }}</Badge>
      </template>
      <button
        type="button"
        class="block w-full rounded-md border border-border bg-background text-foreground transition-colors hover:border-primary/50"
        title="Open formula editor"
        @click="openEditor"
      >
        <MathThumb
          :latex="expression"
          :display="style.display"
          :align="style.align"
          :line-spacing="style.lineSpacing"
          :max-font-size="22"
          class="h-16"
        />
      </button>
      <textarea
        :value="quickText"
        rows="3"
        spellcheck="false"
        autocomplete="off"
        placeholder="LaTeX"
        class="w-full resize-y rounded-md border bg-background px-2 py-1.5 font-mono text-[11px] leading-relaxed focus-visible:outline-none focus-visible:ring-1"
        :class="quickError ? 'border-destructive focus-visible:ring-destructive' : 'border-input focus-visible:ring-ring'"
        @input="onQuickInput"
        @focus="quickFocused = true"
        @blur="onQuickBlur"
      ></textarea>
      <p v-if="quickError" class="text-[10px] text-destructive">{{ quickError }} The page keeps the last formula that worked.</p>
      <Button size="sm" class="h-8 w-full text-xs" @click="openEditor">
        <Maximize2 class="mr-1.5 h-3.5 w-3.5" />Open formula editor
      </Button>
    </SettingsCard>

    <MathSettings :math-style="style" @update:style="applyStyle" />

    <div v-show="isActive" class="space-y-3">
      <!-- Keyed by formula: they read their initial values once, on creation. -->
      <ElementBorder :key="`border-${formulaKey}`" :hasStroke="true" />
      <ElementShadow :key="`shadow-${formulaKey}`" :hasShadow="!!formula.shadow" />
      <ElementOpacity :key="`opacity-${formulaKey}`" />
    </div>
  </div>

  <!-- Formulas saved by older versions are plain pictures: offer to replace them. -->
  <div v-else-if="legacy" class="space-y-3 select-none">
    <ElementPosition />
    <SettingsCard title="Formula">
      <p class="text-[11px] leading-snug text-muted-foreground">
        This formula was saved by an older version of Euclid as a picture, so its LaTeX can’t be edited or restyled.
      </p>
      <Button size="sm" class="h-8 w-full text-xs" @click="replaceLegacy">
        <RefreshCw class="mr-1.5 h-3.5 w-3.5" />Replace with an editable formula
      </Button>
    </SettingsCard>
    <ElementShadow :key="`shadow-${legacy.id}`" :hasShadow="!!legacy.shadow" />
    <ElementOpacity :key="`opacity-${legacy.id}`" />
  </div>
</template>

<script lang="ts" setup>
import { computed, onBeforeUnmount, ref, shallowRef, toRaw, watch } from 'vue'
import { storeToRefs } from 'pinia'
import { debounce } from 'lodash-es'
import { Maximize2, RefreshCw } from 'lucide-vue-next'
import { useMainStore } from '@/store'
import { ElementNames } from '@/types/elements'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import ElementPosition from '../Components/ElementPosition.vue'
import ElementOpacity from '../Components/ElementOpacity.vue'
import ElementBorder from '../Components/ElementBorder.vue'
import ElementShadow from '../Components/ElementShadow.vue'
import SettingsCard from '@/components/ChartEditor/SettingsCard.vue'
import MathSettings from '@/components/MathEditor/MathSettings.vue'
import MathThumb from '@/components/MathEditor/MathThumb.vue'
import { MathFormula } from '@/extension/object/Math'
import useMathEditor from '@/hooks/useMathEditor'
import { commitMathChange, findMath } from '@/hooks/useMathElement'
import useCanvas from '@/views/Canvas/useCanvas'
import type { MathStyle } from '@/utils/math/types'
import { DEFAULT_MATH_STYLE } from '@/utils/math/style'
import { ensureMathEngine, layoutMath } from '@/utils/math/layout'

const { canvasObject } = storeToRefs(useMainStore())
const { openEdit, openCreate } = useMathEditor()

// The formula is changed outside Vue; `version` invalidates the computed views.
const version = ref(0)
const bump = () => {
  version.value++
}
const formula = shallowRef<MathFormula | null>(null)

/** Undo / redo replace the object: follow the new one with the same id. */
const onRemoved = () => {
  const id = (formula.value as any)?.id
  setTimeout(() => {
    const next = findMath(id)
    if (next && next !== formula.value) subscribe(next)
  }, 0)
}

const subscribe = (next: MathFormula | null) => {
  if (next === formula.value) return
  formula.value?.off('math:changed' as any, bump)
  formula.value?.off('removed', onRemoved)
  formula.value = next
  next?.on('math:changed' as any, bump)
  next?.on('removed', onRemoved)
  bump()
}

/** An old picture-only formula (a plain image named "math"). */
const legacy = computed<any>(() => {
  const raw = toRaw(canvasObject.value) as any
  return raw && !(raw instanceof MathFormula) && raw.name === ElementNames.MATH ? raw : null
})

watch(canvasObject, (obj) => {
  const raw = toRaw(obj)
  if (raw instanceof MathFormula) subscribe(raw)
  else if (legacy.value) subscribe(null)
}, { immediate: true })
onBeforeUnmount(() => subscribe(null))

const isActive = computed(() => !!formula.value && toRaw(canvasObject.value) === formula.value)
const formulaKey = computed(() => (formula.value as any)?.id ?? '')
const expression = computed(() => (version.value, formula.value?.mathExpression ?? ''))
const style = computed<MathStyle>(() => (version.value, formula.value?.mathStyle ?? DEFAULT_MATH_STYLE))

// ─── Applying changes ───

const commitSoon = debounce(() => formula.value && commitMathChange(formula.value), 400)

/** Show the change on the canvas now; record it in history (batched while dragging / typing). */
const apply = (patch: { expression?: string; style?: Partial<MathStyle> }, live = false) => {
  const target = formula.value
  if (!target) return
  target.setMath(patch)
  const [canvas] = useCanvas()
  canvas?.requestRenderAll()
  if (live) {
    commitSoon()
  } else {
    commitSoon.cancel()
    commitMathChange(target)
  }
}

const applyStyle = (next: MathStyle, live: boolean) => apply({ style: next }, live)

// ─── Quick LaTeX editing ───
// Only LaTeX that parses reaches the formula, so the page never shows (or saves) a broken one.

const quickText = ref('')
const quickError = ref<string | null>(null)
const quickFocused = ref(false)

watch(expression, (value) => {
  if (!quickFocused.value) {
    quickText.value = value
    quickError.value = null
  }
}, { immediate: true })

const onQuickInput = async (e: Event) => {
  const text = (e.target as HTMLTextAreaElement).value
  quickText.value = text
  if (!text.trim()) {
    quickError.value = 'A formula needs some LaTeX.'
    return
  }
  await ensureMathEngine()
  if (quickText.value !== text) return
  const { error } = layoutMath(text, style.value)
  quickError.value = error ? `${error}.` : null
  if (!error && text !== expression.value) apply({ expression: text }, true)
}

const onQuickBlur = () => {
  quickFocused.value = false
  commitSoon.flush()
  quickText.value = expression.value
  quickError.value = null
}

// ─── Editor ───

const openEditor = () => {
  if (formula.value) openEdit(formula.value)
}

const replaceLegacy = () => {
  if (legacy.value) openCreate({ replaceId: legacy.value.id })
}

/** Keys typed in the panel must not reach canvas shortcuts (Delete would remove the formula). */
const stopUnlessEscape = (e: KeyboardEvent) => {
  const target = e.target as HTMLElement | null
  if (e.key !== 'Escape' && target && target.closest('input, textarea, [contenteditable]')) e.stopPropagation()
}
</script>
