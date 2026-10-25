<template>
  <div ref="box" class="relative flex h-full w-full items-center justify-center overflow-hidden">
    <div
      class="relative overflow-hidden rounded-md shadow-sm ring-1 ring-border"
      :class="transparentBg ? 'chart-preview-checker' : ''"
      :style="{ width: `${display.w}px`, height: `${display.h}px` }"
    >
      <canvas ref="canvas" class="absolute inset-0 h-full w-full"></canvas>
    </div>
  </div>
</template>

<script lang="ts" setup>
import { computed, onBeforeUnmount, onMounted, reactive, ref, watch } from 'vue'
import type { ChartSpec } from '@/utils/chart/types'
import { paintBackground, renderChartCanvas } from '@/utils/chart/engine'

const props = defineProps<{
  spec: ChartSpec
  /** Chart size on the page, in px: the preview is that layout, scaled to fit. */
  width: number
  height: number
}>()

const box = ref<HTMLDivElement | null>(null)
const canvas = ref<HTMLCanvasElement | null>(null)
const avail = reactive({ w: 0, h: 0 })

const display = computed(() => {
  const fit = Math.min(avail.w / props.width, avail.h / props.height)
  const scale = Number.isFinite(fit) && fit > 0 ? fit : 0
  return { w: Math.floor(props.width * scale), h: Math.floor(props.height * scale), scale }
})

const transparentBg = computed(() => !props.spec.options.background || props.spec.options.background === 'transparent')

let frame = 0
const draw = () => {
  frame = 0
  const el = canvas.value
  const { w, h, scale } = display.value
  if (!el || !w || !h) return
  const dpr = window.devicePixelRatio || 1
  el.width = Math.round(w * dpr)
  el.height = Math.round(h * dpr)
  const ctx = el.getContext('2d')
  if (!ctx) return
  ctx.setTransform(1, 0, 0, 1, 0, 0)
  ctx.clearRect(0, 0, el.width, el.height)
  ctx.setTransform(scale * dpr, 0, 0, scale * dpr, 0, 0)
  paintBackground(ctx, props.spec, 0, 0, props.width, props.height)
  const bitmap = renderChartCanvas(props.spec, { width: props.width, height: props.height, pixelRatio: scale * dpr })
  if (bitmap) ctx.drawImage(bitmap, 0, 0, props.width, props.height)
}

const schedule = () => {
  if (!frame) frame = requestAnimationFrame(draw)
}

watch(() => [props.spec, props.width, props.height, display.value.w, display.value.h], schedule, { deep: true })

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
  // Web fonts arriving late change text metrics.
  document.fonts?.ready.then(schedule)
  schedule()
})
onBeforeUnmount(() => {
  observer?.disconnect()
  if (frame) cancelAnimationFrame(frame)
})
</script>

<style scoped>
.chart-preview-checker {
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
