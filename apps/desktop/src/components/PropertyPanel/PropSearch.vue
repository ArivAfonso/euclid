<template>
  <!--
    The search field over Figma's layers and assets: a filled box with a
    magnifier, the query, and a clear button once there is one. A hairline on
    hover, a darker one while typing. Enter emits `submit`, for searches that
    run on demand; Escape clears the query first.
  -->
  <div
    :class="cn(
      'flex h-7 min-w-0 flex-1 items-center gap-1.5 rounded-[5px] border border-transparent bg-prop-box pl-2 pr-1 text-[11px] transition-colors',
      'hover:border-prop-border focus-within:border-prop-border-strong focus-within:bg-transparent',
      props.class,
    )"
    @mousedown.self.prevent="input?.focus()"
  >
    <Search class="h-3.5 w-3.5 shrink-0 stroke-[1.5] text-prop-icon" aria-hidden="true" />
    <input
      ref="input"
      :value="modelValue"
      type="text"
      autocomplete="off"
      spellcheck="false"
      :placeholder="placeholder"
      :aria-label="ariaLabel || placeholder"
      class="h-full min-w-0 flex-1 bg-transparent text-prop-value outline-none placeholder:text-prop-dim"
      @input="emit('update:modelValue', ($event.target as HTMLInputElement).value)"
      @keydown.enter.prevent="emit('submit')"
      @keydown.esc="onEscape"
    />
    <button
      v-if="modelValue"
      type="button"
      class="flex h-5 w-5 shrink-0 items-center justify-center rounded-[3px] text-prop-icon transition-colors hover:bg-prop-hover hover:text-prop-value"
      aria-label="Clear search"
      @click="clear"
    >
      <X class="h-3 w-3 stroke-[2]" />
    </button>
  </div>
</template>

<script lang="ts" setup>
import { ref, type HTMLAttributes } from 'vue'
import { Search, X } from 'lucide-vue-next'
import { cn } from '@/lib/utils'

const props = withDefaults(defineProps<{
  modelValue?: string
  placeholder?: string
  ariaLabel?: string
  class?: HTMLAttributes['class']
}>(), {
  modelValue: '',
  placeholder: 'Search',
})

const emit = defineEmits<{
  'update:modelValue': [value: string]
  /** Enter was pressed */
  submit: []
}>()

const input = ref<HTMLInputElement | null>(null)

const clear = () => {
  emit('update:modelValue', '')
  input.value?.focus()
}

const onEscape = (event: KeyboardEvent) => {
  if (!props.modelValue) return
  // Only a query to clear keeps Escape from the editor (which deselects on it)
  event.stopPropagation()
  clear()
}
</script>
