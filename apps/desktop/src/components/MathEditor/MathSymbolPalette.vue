<template>
  <div class="space-y-2">
    <!-- Groups as the sidebar's text tabs (the open one on a grey pill), symbols as grey tiles -->
    <div class="flex flex-wrap gap-0.5" role="tablist" aria-label="Symbol groups">
      <button
        v-for="g in MATH_SYMBOLS"
        :key="g.id"
        type="button"
        role="tab"
        :class="TAB_CLASS"
        :aria-selected="g.id === group.id"
        :data-active="g.id === group.id || undefined"
        @click="active = g.id"
      >{{ g.label }}</button>
    </div>
    <div class="grid gap-1" :style="{ gridTemplateColumns: `repeat(${group.columns}, minmax(0, 1fr))` }">
      <button
        v-for="(symbol, i) in group.symbols"
        :key="`${group.id}-${i}`"
        type="button"
        class="math-symbol flex items-center justify-center overflow-hidden rounded-[5px] bg-prop-box text-prop-value transition-colors hover:bg-prop-box-hover focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-inset focus-visible:ring-prop-border-strong"
        :class="group.columns > 6 ? 'h-9 text-[13px]' : 'h-11 text-[11px]'"
        :title="`${symbol.title}  ·  ${symbol.insert ?? symbol.show}`"
        @mousedown.prevent
        @click="emit('insert', symbol.insert ?? symbol.show)"
      >
        <span v-if="ready" class="pointer-events-none" v-html="renderMathHtml(symbol.show)"></span>
      </button>
    </div>
  </div>
</template>

<script lang="ts" setup>
import { computed, onMounted, ref } from 'vue'
import { TAB_CLASS } from '@/components/PropertyPanel'
import { MATH_SYMBOLS } from '@/utils/math/library'
import { ensureMathEngine, mathEngineReady, renderMathHtml } from '@/utils/math/layout'

const emit = defineEmits<{ insert: [snippet: string] }>()

const active = ref(MATH_SYMBOLS[0].id)
const group = computed(() => MATH_SYMBOLS.find((g) => g.id === active.value) ?? MATH_SYMBOLS[0])
const ready = ref(mathEngineReady())

onMounted(() => {
  if (!ready.value) ensureMathEngine().then(() => (ready.value = true), () => undefined)
})
</script>

<style scoped>
/* KaTeX's own spacing would push big symbols out of the small buttons. */
.math-symbol :deep(.katex) {
  line-height: 1;
}
</style>
