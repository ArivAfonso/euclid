<template>
  <div class="relative aspect-[4/3] w-full overflow-hidden rounded" :style="{ backgroundColor: isDarkMode ? DARK.surface : '#ffffff' }">
    <img v-if="src" :src="src" alt="" class="absolute inset-0 h-full w-full object-contain" draggable="false" />
  </div>
</template>

<script lang="ts" setup>
import { onBeforeUnmount, ref, watch } from 'vue'
import { storeToRefs } from 'pinia'
import { useMainStore } from '@/store'
import { createChartSpec } from '@/utils/chart/create'
import { renderChartCanvas } from '@/utils/chart/engine'

const props = defineProps<{ presetId: string; palette?: string }>()

const { isDarkMode } = storeToRefs(useMainStore())

/** Dark-theme chrome for the thumbnails: surface, hairline grid, unfilled tracks. */
const DARK = { surface: '#1a1a19', grid: '#2c2c2a', track: '#383835' }

const src = ref('')
let cancelled = false

const key = () => `${props.presetId}|${props.palette ?? ''}|${isDarkMode.value ? 'dark' : 'light'}`

const load = () => {
  const k = key()
  const cached = cache.get(k)
  if (cached) {
    src.value = cached
    return
  }
  src.value = ''
  enqueue(() => {
    if (cancelled || key() !== k) return
    const spec = createChartSpec(props.presetId, { width: 240 })
    if (props.palette) spec.options.palette = props.palette
    // Thumbnails are icons: thicker strokes, no text.
    spec.options.lineWidth = 3
    spec.options.pointSize = 7
    spec.options.padding = 10
    if (isDarkMode.value) {
      // The tile paints the surface; `background` here only sets marker rings and gaps.
      spec.options.background = DARK.surface
      spec.options.gridColor = DARK.grid
      spec.options.trackColor = DARK.track
    }
    const canvas = renderChartCanvas(spec, { width: 240, height: 180, pixelRatio: 1, minimal: true })
    const url = canvas?.toDataURL('image/png') ?? ''
    cache.set(k, url)
    if (!cancelled && key() === k) src.value = url
  })
}

watch(() => [props.presetId, props.palette, isDarkMode.value], load, { immediate: true })
onBeforeUnmount(() => {
  cancelled = true
})
</script>

<script lang="ts">
const cache = new Map<string, string>()
const queue: (() => void)[] = []
let running = false

/** Render thumbnails one per frame so opening the gallery never stalls. */
const enqueue = (job: () => void) => {
  queue.push(job)
  if (running) return
  running = true
  const step = () => {
    const next = queue.shift()
    if (!next) {
      running = false
      return
    }
    try {
      next()
    } finally {
      requestAnimationFrame(step)
    }
  }
  requestAnimationFrame(step)
}
</script>
