<template>
  <div
    ref="box"
    class="relative h-full w-full overflow-auto rounded-[5px]"
    :class="backdrop === 'checker' ? 'math-preview-checker' : ''"
    :style="backdrop === 'checker' ? undefined : { backgroundColor: BACKDROPS[backdrop] }"
  >
    <div class="flex min-h-full min-w-full items-center justify-center p-4" :style="{ width: `${stage.w}px`, height: `${stage.h}px` }">
      <canvas
        ref="canvas"
        class="block shrink-0 transition-opacity"
        :class="dimmed ? 'opacity-40' : ''"
        :style="{ width: `${display.w}px`, height: `${display.h}px` }"
      ></canvas>
    </div>
    <p v-if="!layout.items.length" class="pointer-events-none absolute inset-0 flex items-center justify-center text-[11px] text-prop-label">
      Type a formula to see it here
    </p>
  </div>
</template>

<script lang="ts" setup>
import { computed, onBeforeUnmount, onMounted, reactive, ref, watch } from 'vue'
import type { MathLayout, MathStyle } from '@/utils/math/types'
import { type MathFrame, mathBoxSize, paintMathBox } from '@/utils/math/paint'

export type PreviewBackdrop = 'checker' | 'light' | 'dark'

const props = withDefaults(defineProps<{
  layout: MathLayout
  mathStyle: MathStyle
  frame?: MathFrame | null
  /** Fit the preview area, or show the formula at its size on the page. */
  zoom?: 'fit' | 'actual'
  backdrop?: PreviewBackdrop
  /** The LaTeX has an error: the last good formula is shown faded. */
  dimmed?: boolean
}>(), {
  frame: null,
  zoom: 'fit',
  backdrop: 'checker',
  dimmed: false,
})

const BACKDROPS: Record<PreviewBackdrop, string> = { checker: '#ffffff', light: '#ffffff', dark: '#1c1c1c' }
/** Room around the formula inside the preview area (matches the stage's p-4). */
const GUTTER = 32
/** Fitting never blows a tiny formula up further than this. */
const MAX_FIT = 4

const box = ref<HTMLDivElement | null>(null)
const canvas = ref<HTMLCanvasElement | null>(null)
const avail = reactive({ w: 0, h: 0 })

/** The formula's box on the page, plus room for its border. */
const page = computed(() => {
  const { width, height } = mathBoxSize(props.layout, props.mathStyle)
  const pad = props.frame && props.frame.stroke ? props.frame.strokeWidth / 2 : 0
  return { w: width + pad * 2, h: height + pad * 2, pad, width, height }
})

const display = computed(() => {
  let scale = 1
  if (props.zoom === 'fit') {
    const fit = Math.min((avail.w - GUTTER) / page.value.w, (avail.h - GUTTER) / page.value.h, MAX_FIT)
    scale = Number.isFinite(fit) && fit > 0 ? fit : 0
  }
  return { w: Math.max(1, Math.floor(page.value.w * scale)), h: Math.max(1, Math.floor(page.value.h * scale)), scale }
})

/** At 100% a large formula scrolls; otherwise the stage just fills the box. */
const stage = computed(() => ({
  w: Math.max(avail.w, display.value.w + GUTTER),
  h: Math.max(avail.h, display.value.h + GUTTER),
}))

let frame = 0
const draw = () => {
  frame = 0
  const el = canvas.value
  const { w, h, scale } = display.value
  if (!el || !scale) return
  const dpr = window.devicePixelRatio || 1
  el.width = Math.round(w * dpr)
  el.height = Math.round(h * dpr)
  const ctx = el.getContext('2d')
  if (!ctx) return
  ctx.setTransform(1, 0, 0, 1, 0, 0)
  ctx.clearRect(0, 0, el.width, el.height)
  if (!props.layout.items.length) return
  ctx.setTransform(scale * dpr, 0, 0, scale * dpr, 0, 0)
  const { pad, width, height } = page.value
  paintMathBox(ctx, props.layout, props.mathStyle, pad, pad, { width, height, frame: props.frame })
}

const schedule = () => {
  if (!frame) frame = requestAnimationFrame(draw)
}

// Layouts and styles are replaced, never mutated: no deep watch over the display list.
watch(() => [props.layout, props.mathStyle, props.frame, display.value.w, display.value.h, display.value.scale], schedule)

let observer: ResizeObserver | null = null
onMounted(() => {
  if (!box.value) return
  const measure = () => {
    avail.w = box.value?.clientWidth ?? 0
    avail.h = box.value?.clientHeight ?? 0
  }
  measure()
  observer = new ResizeObserver(measure)
  observer.observe(box.value)
  schedule()
})
onBeforeUnmount(() => {
  observer?.disconnect()
  if (frame) cancelAnimationFrame(frame)
})
</script>

<style scoped>
.math-preview-checker {
  background-color: #fff;
  background-image:
    linear-gradient(45deg, rgba(0, 0, 0, 0.04) 25%, transparent 25%),
    linear-gradient(-45deg, rgba(0, 0, 0, 0.04) 25%, transparent 25%),
    linear-gradient(45deg, transparent 75%, rgba(0, 0, 0, 0.04) 75%),
    linear-gradient(-45deg, transparent 75%, rgba(0, 0, 0, 0.04) 75%);
  background-size: 16px 16px;
  background-position: 0 0, 0 8px, 8px -8px, -8px 0;
}
</style>
