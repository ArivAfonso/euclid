<template>
  <!--
    Figma's paint field: one filled box holding the swatch (opens the picker)
    and the editable hex, then, split off by a gap of the background, the
    opacity. The end part can be swapped for another value (a stroke's
    weight ...) through the `end` slot, and the picker for a custom popover
    (fill types ...) through the `popover` slot. With `text` the hex is a
    read-only name instead ("Linear", "Image" ...), for paints that aren't
    one color.
  -->
  <div
    :class="cn(
      'flex h-6 min-w-0 flex-1 items-stretch overflow-hidden rounded-[5px] border text-[11px] transition-colors',
      disabled
        ? 'pointer-events-none border-prop-border opacity-50'
        : 'border-transparent bg-prop-box hover:border-prop-border focus-within:border-prop-border-strong',
      props.class,
    )"
  >
    <div class="flex min-w-0 flex-1 items-center gap-2 pl-[5px] pr-2">
      <Popover v-model:open="open">
        <PopoverTrigger as-child>
          <button
            type="button"
            class="bg-checker relative h-3.5 w-3.5 shrink-0 overflow-hidden rounded-[3px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-prop-border-strong"
            :aria-label="`${label || 'Color'}: open ${$slots.popover ? 'settings' : 'color picker'}`"
            :disabled="disabled"
          >
            <span class="absolute inset-0 rounded-[3px] bg-cover bg-center" :style="swatchStyle" />
            <span class="absolute inset-0 rounded-[3px] shadow-[inset_0_0_0_1px_rgba(0,0,0,0.1)] dark:shadow-[inset_0_0_0_1px_rgba(255,255,255,0.15)]" />
            <span v-if="isEmpty && !swatch" class="absolute left-1/2 top-[-3px] h-[20px] w-px -translate-x-1/2 rotate-45 bg-red-500" />
          </button>
        </PopoverTrigger>
        <slot name="popover" :close="() => (open = false)">
          <ColorPickerPopoverContent :side="side">
            <ColorPicker :model-value="isEmpty ? '#ffffff' : (modelValue ?? '#ffffff')" @update:model-value="(color: string) => emit('update:modelValue', color)" />
          </ColorPickerPopoverContent>
        </slot>
      </Popover>
      <button
        v-if="text"
        type="button"
        class="h-full min-w-0 flex-1 truncate text-left text-prop-value outline-none"
        :aria-label="`${label || 'Paint'}: open settings`"
        :disabled="disabled"
        @click="open = true"
      >{{ text }}</button>
      <input
        v-else
        :value="focused ? draft : hexLabel"
        type="text"
        autocomplete="off"
        spellcheck="false"
        maxlength="24"
        :disabled="disabled"
        :aria-label="`${label || 'Color'} hex`"
        class="h-full w-full min-w-0 bg-transparent uppercase tabular-nums text-prop-value outline-none placeholder:normal-case placeholder:text-prop-dim"
        :class="isEmpty && !focused && 'normal-case !text-prop-label'"
        @focus="onFocus"
        @blur="onBlur"
        @input="draft = ($event.target as HTMLInputElement).value"
        @keydown.enter.prevent="($event.target as HTMLInputElement).blur()"
        @keydown.esc.prevent="cancel($event)"
      />
    </div>
    <template v-if="$slots.end || alpha">
      <!-- The gap is the surface's own color, like Figma's split field -->
      <span class="w-px shrink-0 bg-prop-panel" aria-hidden="true" />
      <div class="flex shrink-0 items-stretch" :class="!$slots.end && 'w-[54px]'">
        <slot name="end">
          <PropNumber
            class="rounded-none border-0 bg-transparent px-1.5 hover:border-0 focus-within:bg-transparent"
            :model-value="alphaPercent"
            suffix="%"
            :min="0"
            :max="100"
            :precision="0"
            :disabled="disabled || isEmpty"
            :aria-label="`${label || 'Color'} opacity`"
            @update:model-value="changeAlpha"
          />
        </slot>
      </div>
    </template>
  </div>
</template>

<script lang="ts" setup>
import { computed, ref, type HTMLAttributes } from 'vue'
import tinycolor from 'tinycolor2'
import { Popover, PopoverTrigger } from '@/components/ui/popover'
import ColorPicker from '@/components/ColorPicker/index.vue'
import ColorPickerPopoverContent from '@/components/ColorPicker/ColorPickerPopoverContent.vue'
import { cn } from '@/lib/utils'
import PropNumber from './PropNumber.vue'

const props = withDefaults(defineProps<{
  modelValue?: string | null
  /** Show the opacity as an editable percentage */
  alpha?: boolean
  label?: string
  /** Text shown when there is no color */
  emptyLabel?: string
  /** CSS background for the swatch instead of the color (a gradient, an image ...) */
  swatch?: string
  /** Read-only name instead of the hex; clicking it opens the popover */
  text?: string
  disabled?: boolean
  /** Where the color picker opens: toward the canvas, so left from the right sidebar and right from the left one */
  side?: 'left' | 'right'
  class?: HTMLAttributes['class']
}>(), {
  modelValue: '',
  alpha: false,
  emptyLabel: 'None',
  side: 'left',
})

const emit = defineEmits<{ 'update:modelValue': [value: string] }>()

const open = ref(false)
const focused = ref(false)
const draft = ref('')
let cancelled = false

const parsed = computed(() => tinycolor(props.modelValue || ''))
const isEmpty = computed(() => !props.modelValue || props.modelValue === 'transparent' || !parsed.value.isValid())
const hexLabel = computed(() => (isEmpty.value ? props.emptyLabel : parsed.value.toHex().toUpperCase()))
const alphaPercent = computed(() => (isEmpty.value ? 0 : Math.round(parsed.value.getAlpha() * 100)))
const swatchStyle = computed(() => {
  if (props.swatch) return { background: props.swatch }
  return { backgroundColor: isEmpty.value ? 'transparent' : (props.modelValue ?? undefined) }
})

const toOutput = (color: tinycolor.Instance) => (color.getAlpha() < 1 ? color.toRgbString() : color.toHexString())

const onFocus = (event: FocusEvent) => {
  focused.value = true
  cancelled = false
  draft.value = isEmpty.value ? '' : parsed.value.toHex().toUpperCase()
  requestAnimationFrame(() => (event.target as HTMLInputElement | null)?.select())
}

const onBlur = () => {
  if (!focused.value) return
  focused.value = false
  if (cancelled) return
  const text = draft.value.trim()
  if (!text) return
  const next = tinycolor(/^[0-9a-f]{3,8}$/i.test(text) ? `#${text}` : text)
  if (!next.isValid()) return
  // Typing a hex keeps the current opacity
  if (!isEmpty.value && !/^#?[0-9a-f]{8}$/i.test(text)) next.setAlpha(parsed.value.getAlpha())
  const output = toOutput(next)
  if (!isEmpty.value && tinycolor.equals(next, parsed.value)) return
  emit('update:modelValue', output)
}

const cancel = (event: KeyboardEvent) => {
  cancelled = true
  ;(event.target as HTMLInputElement).blur()
}

const changeAlpha = (percent: number) => {
  if (isEmpty.value) return
  const next = parsed.value.clone().setAlpha(Math.min(100, Math.max(0, percent)) / 100)
  emit('update:modelValue', toOutput(next))
}
</script>
