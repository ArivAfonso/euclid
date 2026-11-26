<template>
  <!--
    A Figma-style number field: a filled box with a dim prefix ("X", an
    icon ...) then the value; a hairline on hover, a darker one while typing.
    Drag sideways anywhere on it to scrub the value (Shift = x10, Alt = x0.1),
    click to type (simple sums like 120+40 work), arrow keys to nudge.
  -->
  <Popover v-model:open="presetsOpen">
  <PopoverAnchor as-child>
  <div
    :class="cn(
      'group/num relative flex h-6 min-w-0 flex-1 items-center gap-2 rounded-[5px] border px-2 text-[11px] transition-colors',
      disabled
        ? 'pointer-events-none border-prop-border bg-transparent opacity-50'
        : 'border-transparent bg-prop-box hover:border-prop-border focus-within:border-prop-border-strong focus-within:bg-transparent',
      !disabled && (focused ? 'cursor-text' : 'cursor-ew-resize'),
      props.class,
    )"
    :title="title"
    @mousedown="onMouseDown"
  >
    <span
      v-if="icon || prefix"
      class="-ml-0.5 flex min-w-[12px] shrink-0 items-center justify-center text-prop-dim select-none [&_svg]:stroke-[1.5]"
      :class="icon && 'text-prop-icon'"
    >
      <component :is="icon" v-if="icon" class="h-3.5 w-3.5" />
      <template v-else>{{ prefix }}</template>
    </span>
    <div class="flex h-full min-w-0 flex-1 items-center gap-0.5">
      <input
        ref="input"
        :value="display"
        type="text"
        inputmode="decimal"
        autocomplete="off"
        spellcheck="false"
        :placeholder="placeholder"
        :disabled="disabled"
        :aria-label="ariaLabel || title || prefix"
        class="h-full w-full min-w-0 flex-1 bg-transparent tabular-nums text-prop-value outline-none placeholder:text-prop-dim"
        :class="!focused && 'pointer-events-none select-none'"
        @focus="onFocus"
        @blur="onBlur"
        @input="draft = ($event.target as HTMLInputElement).value"
        @keydown="onKeydown"
      />
      <PopoverTrigger v-if="options?.length" as-child>
        <!-- At the field's right edge, like the icon on the left (-mr-1 mirrors its -ml-0.5) -->
        <button
          type="button"
          tabindex="-1"
          class="-mr-1 flex h-4 w-4 shrink-0 cursor-pointer items-center justify-center rounded-[3px] text-prop-icon hover:bg-prop-hover hover:text-prop-value data-[state=open]:text-prop-value"
          :aria-label="`${ariaLabel || title || 'Value'} presets`"
          @mousedown.stop
        >
          <ChevronDown class="h-3 w-3 stroke-[2]" />
        </button>
      </PopoverTrigger>
    </div>
  </div>
  </PopoverAnchor>
  <!-- Opens under the whole field (not the little chevron), as wide as the field -->
  <PopoverContent
    v-if="options?.length"
    class="w-[var(--reka-popover-trigger-width)] min-w-[76px] p-1"
    align="start"
    side="bottom"
    :side-offset="4"
    @open-auto-focus.prevent
  >
    <div class="max-h-[260px] space-y-px overflow-y-auto">
      <button
        v-for="item in options"
        :key="item"
        type="button"
        class="w-full rounded px-2 py-1 text-left text-xs tabular-nums hover:bg-accent"
        :class="Number(item) === numeric && 'bg-accent'"
        @click="pickPreset(item)"
      >{{ item }}</button>
    </div>
  </PopoverContent>
  </Popover>
</template>

<script lang="ts" setup>
import { computed, nextTick, onBeforeUnmount, ref, type Component, type HTMLAttributes } from 'vue'
import { ChevronDown } from 'lucide-vue-next'
import { Popover, PopoverAnchor, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { cn } from '@/lib/utils'

const props = withDefaults(defineProps<{
  modelValue?: number | string | null
  prefix?: string
  icon?: Component
  /** Shown right after the value: %, °, px ... */
  suffix?: string
  min?: number
  max?: number
  step?: number
  /** Value change per dragged pixel (defaults to the step) */
  dragStep?: number
  /** Decimal places kept when typing or scrubbing */
  precision?: number
  /** Decimal places shown at rest. Defaults to the decimals of the step, so whole-number fields show whole numbers */
  displayPrecision?: number
  /** Quick picks in a small dropdown (font sizes, line heights ...) */
  options?: (number | string)[]
  disabled?: boolean
  placeholder?: string
  title?: string
  ariaLabel?: string
  class?: HTMLAttributes['class']
}>(), {
  step: 1,
  precision: 2,
})

const emit = defineEmits<{
  /** Every change, also live while scrubbing */
  'update:modelValue': [value: number]
  /** Once a change is finished: Enter, blur, arrow key, end of a drag, a preset */
  commit: [value: number]
}>()

const input = ref<HTMLInputElement | null>(null)
const focused = ref(false)
const draft = ref('')
const liveValue = ref<number | null>(null)
const presetsOpen = ref(false)
let cancelled = false

const numeric = computed<number | null>(() => {
  const value = typeof props.modelValue === 'number' ? props.modelValue : parseFloat(String(props.modelValue ?? ''))
  return Number.isFinite(value) ? value : null
})

const format = (value: number, digits = props.precision) => {
  const factor = 10 ** digits
  const rounded = Math.round(value * factor) / factor
  return String(Object.is(rounded, -0) ? 0 : rounded)
}

const display = computed(() => {
  // Typing shows the value as it is; the decimals only appear while editing
  if (focused.value) return draft.value
  // Scrubbing moves through decimals, so it shows them
  if (liveValue.value !== null) return format(liveValue.value, props.precision) + (props.suffix ?? '')
  const value = numeric.value
  if (value === null) {
    // A non-number like "Multiple values" from a mixed selection
    if (props.modelValue === null || props.modelValue === undefined || props.modelValue === '') return ''
    return 'Mixed'
  }
  return format(value, restDigits.value) + (props.suffix ?? '')
})

const stepDecimals = computed(() => {
  const steps = [props.step, props.dragStep ?? props.step]
  return Math.max(...steps.map((s) => (String(s).split('.')[1] ?? '').length), 0)
})

/** Decimals shown at rest: whole numbers for whole-number fields (X, W, rotation ...) */
const restDigits = computed(() => props.displayPrecision ?? stepDecimals.value)

const clamp = (value: number) => {
  let next = value
  if (props.min !== undefined) next = Math.max(props.min, next)
  if (props.max !== undefined) next = Math.min(props.max, next)
  return Number(next.toFixed(Math.max(stepDecimals.value, props.precision)))
}

/** A number, or a simple sum typed into the field: 100+20, 300/2 ... */
const evaluate = (text: string): number | null => {
  const cleaned = text.replace(/[^\d.+\-*/\s]/g, '').trim()
  const sum = cleaned.match(/^(-?\d*\.?\d+)\s*([+\-*/])\s*(-?\d*\.?\d+)$/)
  if (sum) {
    const a = parseFloat(sum[1])
    const b = parseFloat(sum[3])
    switch (sum[2]) {
      case '+': return a + b
      case '-': return a - b
      case '*': return a * b
      case '/': return b === 0 ? null : a / b
    }
  }
  const value = parseFloat(cleaned)
  return Number.isFinite(value) ? value : null
}

const commitValue = (value: number) => {
  const next = clamp(value)
  emit('update:modelValue', next)
  emit('commit', next)
}

const applyDraft = () => {
  const value = evaluate(draft.value)
  if (value === null) return
  if (numeric.value !== null && clamp(value) === clamp(numeric.value)) return
  commitValue(value)
}

const onFocus = () => {
  focused.value = true
  cancelled = false
  draft.value = numeric.value === null ? '' : format(numeric.value)
  nextTick(() => input.value?.select())
}

const onBlur = () => {
  if (!focused.value) return
  focused.value = false
  if (!cancelled) applyDraft()
}

const onKeydown = (event: KeyboardEvent) => {
  if (event.key === 'Enter') {
    event.preventDefault()
    input.value?.blur()
  } else if (event.key === 'Escape') {
    event.preventDefault()
    cancelled = true
    input.value?.blur()
  } else if (event.key === 'ArrowUp' || event.key === 'ArrowDown') {
    event.preventDefault()
    const base = evaluate(draft.value) ?? numeric.value ?? 0
    const delta = props.step * (event.shiftKey ? 10 : 1) * (event.key === 'ArrowUp' ? 1 : -1)
    const next = clamp(base + delta)
    draft.value = format(next)
    commitValue(next)
    nextTick(() => input.value?.select())
  }
}

const pickPreset = (item: number | string) => {
  presetsOpen.value = false
  const value = evaluate(String(item))
  if (value !== null) commitValue(value)
}

// ─── Scrubbing ───

const DRAG_THRESHOLD = 3
let startX = 0
let lastX = 0
let accumulated = 0
let dragging = false

const onMouseDown = (event: MouseEvent) => {
  if (props.disabled || focused.value || event.button !== 0) return
  event.preventDefault()
  startX = lastX = event.clientX
  accumulated = numeric.value ?? 0
  dragging = false
  window.addEventListener('mousemove', onMouseMove)
  window.addEventListener('mouseup', onMouseUp)
}

const onMouseMove = (event: MouseEvent) => {
  if (!dragging) {
    if (Math.abs(event.clientX - startX) < DRAG_THRESHOLD) return
    dragging = true
    lastX = event.clientX
    document.body.style.cursor = 'ew-resize'
    return
  }
  const speed = event.shiftKey ? 10 : event.altKey ? 0.1 : 1
  accumulated += (event.clientX - lastX) * (props.dragStep ?? props.step) * speed
  lastX = event.clientX
  const next = clamp(accumulated)
  if (next === liveValue.value) return
  liveValue.value = next
  emit('update:modelValue', next)
}

const stopListening = () => {
  window.removeEventListener('mousemove', onMouseMove)
  window.removeEventListener('mouseup', onMouseUp)
  document.body.style.cursor = ''
}

const onMouseUp = () => {
  stopListening()
  if (dragging) {
    dragging = false
    const value = liveValue.value
    liveValue.value = null
    if (value !== null) emit('commit', value)
  } else {
    input.value?.focus()
  }
}

onBeforeUnmount(stopListening)
</script>
