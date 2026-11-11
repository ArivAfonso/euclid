<template>
  <!-- In the right sidebar: a section like the other property sections (Figma-style header) -->
  <section v-if="compact" class="border-b border-prop-divider px-4 pb-4">
    <div class="flex h-10 items-center justify-between gap-1">
      <h3 class="min-w-0 flex-1 truncate text-[11px] font-semibold text-prop-title select-none">{{ title }}</h3>
      <div v-if="$slots.action" class="flex shrink-0 items-center gap-0.5"><slot name="action" /></div>
    </div>
    <div class="prop-compact space-y-2">
      <slot />
    </div>
  </section>

  <div v-else class="space-y-2.5 border-t border-prop-divider pt-3 first:border-t-0 first:pt-0">
    <div class="flex items-center justify-between">
      <h3 class="text-[11px] font-semibold text-prop-title select-none">
        {{ title }}
      </h3>
      <slot name="action" />
    </div>
    <slot />
  </div>
</template>

<script lang="ts" setup>
import { useCompactPanel } from '@/components/PropertyPanel'

defineProps<{ title: string }>()

const compact = useCompactPanel()
</script>
