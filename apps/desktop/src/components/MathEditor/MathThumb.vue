<template>
  <div ref="box" class="relative w-full overflow-hidden">
    <canvas ref="canvas" class="absolute inset-0 h-full w-full"></canvas>
  </div>
</template>

<script lang="ts" setup>
import { onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { storeToRefs } from 'pinia'
import { useMainStore } from '@/store'
import type { MathAlign } from '@/utils/math/types'
import { ensureMathEngine, layoutMath } from '@/utils/math/layout'
import { paintFormula } from '@/utils/math/paint'

/** A formula drawn to fit its box, in the text color (library tiles, the panel). */
const props = withDefaults(defineProps<{
  latex: string
  display?: boolean
  align?: MathAlign
  lineSpacing?: number
  /** Largest font size it is drawn at, px. */
  maxFontSize?: number
  /** Room kept around the formula, px. */
  inset?: number
}>(), {
  display: true,
  align: 'center',
  lineSpacing: 1,
  maxFontSize: 16,
  inset: 6,
})

const { isDarkMode } = storeToRefs(useMainStore())

const box = ref<HTMLDivElement | null>(null)
const canvas = ref<HTMLCanvasElement | null>(null)
let alive = true

const draw = () => {
  const el = canvas.value
  const host = box.value
  if (!alive || !el || !host) return
  const w = host.clientWidth
  const h = host.clientHeight
  if (!w || !h) return
  const dpr = window.devicePixelRatio || 1
  el.width = Math.round(w * dpr)
  el.height = Math.round(h * dpr)
  const ctx = el.getContext('2d')
  if (!ctx) return
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
  ctx.clearRect(0, 0, w, h)
  const { layout } = layoutMath(props.latex, { display: props.display, align: props.align, lineSpacing: props.lineSpacing })
  if (!layout.items.length) return
  const fs = Math.min(props.maxFontSize, (w - props.inset * 2) / layout.width, (h - props.inset * 2) / layout.height)
  if (!(fs > 0)) return
  const color = getComputedStyle(host).color
  paintFormula(ctx, layout, (w - layout.width * fs) / 2, (h - layout.height * fs) / 2, { fontSize: fs, color, weight: 0 })
}

const schedule = () => {
  ensureMathEngine().then(() => enqueue(draw), () => undefined)
}

watch(() => [props.latex, props.display, props.align, props.lineSpacing, props.maxFontSize, isDarkMode.value], schedule)

let observer: ResizeObserver | null = null
onMounted(() => {
  schedule()
  if (box.value) {
    observer = new ResizeObserver(schedule)
    observer.observe(box.value)
  }
})
onBeforeUnmount(() => {
  alive = false
  observer?.disconnect()
})
</script>

<script lang="ts">
const queue = new Set<() => void>()
let running = false

/** Draw thumbnails a few per frame so opening the library never stalls. */
const enqueue = (job: () => void) => {
  queue.add(job)
  if (running) return
  running = true
  const step = () => {
    const started = performance.now()
    for (const next of queue) {
      queue.delete(next)
      try {
        next()
      } catch (err) {
        console.error('Formula thumbnail failed:', err)
      }
      if (performance.now() - started > 8) break
    }
    if (queue.size) requestAnimationFrame(step)
    else running = false
  }
  requestAnimationFrame(step)
}
</script>
