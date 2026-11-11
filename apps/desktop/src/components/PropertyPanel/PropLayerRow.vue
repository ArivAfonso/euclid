<template>
  <!--
    One entry of a Fill / Stroke / Effects list, like Figma's: its controls,
    then show / hide and remove. A hidden entry is dimmed. Extra icon buttons
    (settings ...) go in the `actions` slot, before the eye.
  -->
  <div :class="cn('flex min-w-0 items-center gap-2', props.class)">
    <div class="flex min-w-0 flex-1 items-center gap-2 transition-opacity" :class="!visible && 'opacity-50'">
      <slot />
    </div>
    <div class="flex shrink-0 items-center gap-0.5">
      <slot name="actions" />
      <PropIconButton v-if="toggleable" :label="visible ? `Hide ${name}` : `Show ${name}`" @click="emit('toggle')">
        <Eye v-if="visible" />
        <EyeOff v-else />
      </PropIconButton>
      <PropIconButton :label="`Remove ${name}`" @click="emit('remove')"><Minus /></PropIconButton>
    </div>
  </div>
</template>

<script lang="ts" setup>
import type { HTMLAttributes } from 'vue'
import { Eye, EyeOff, Minus } from 'lucide-vue-next'
import { cn } from '@/lib/utils'
import PropIconButton from './PropIconButton.vue'

const props = withDefaults(defineProps<{
  /** Name in the button labels: "fill", "stroke", "drop shadow" ... */
  name: string
  visible?: boolean
  /** Show the eye button */
  toggleable?: boolean
  class?: HTMLAttributes['class']
}>(), {
  visible: true,
  toggleable: true,
})

const emit = defineEmits<{ toggle: []; remove: [] }>()
</script>
