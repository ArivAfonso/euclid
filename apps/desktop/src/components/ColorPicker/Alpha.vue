<template>
  <!-- Same geometry as the hue slider: drag on the row, handle positioned on an inset strip -->
  <div class="relative cursor-pointer py-0.5" @mousedown="$event => handleMouseDown($event)">
    <div class="bg-checker h-2.5 overflow-hidden rounded-full">
      <div class="h-full w-full rounded-[inherit] ring-1 ring-inset ring-black/10 dark:ring-white/10" :style="{ background: gradientColor }"></div>
    </div>
    <div ref="alphaRef" class="pointer-events-none absolute inset-y-0 inset-x-[7px]">
      <div
        class="bg-checker absolute top-1/2 h-3.5 w-3.5 -translate-x-1/2 -translate-y-1/2 overflow-hidden rounded-full border-2 border-white shadow-[0_0_0_1px_rgba(0,0,0,0.2),0_1px_3px_rgba(0,0,0,0.35)]"
        :style="{ left: color.a * 100 + '%' }"
      >
        <div class="h-full w-full" :style="{ background: thumbColor }"></div>
      </div>
    </div>
  </div>
</template>

<script lang="ts" setup>
import { computed, onUnmounted, PropType, ref } from 'vue'

import { ColorFormats } from 'tinycolor2'

const props = defineProps({
  value: {
    type: Object as PropType<ColorFormats.RGBA>,
    required: true,
  },
})

const emit = defineEmits<{
  (event: 'colorChange', payload: ColorFormats.RGBA): void
}>()

const color = computed(() => props.value)
    
const gradientColor = computed(() => {
  const rgbaStr = [color.value.r, color.value.g, color.value.b].join(',')
  return `linear-gradient(to right, rgba(${rgbaStr}, 0) 0%, rgba(${rgbaStr}, 1) 100%)`
})

const thumbColor = computed(() => `rgba(${color.value.r}, ${color.value.g}, ${color.value.b}, ${color.value.a})`)

const alphaRef = ref<HTMLElement>()
const handleChange = (e: MouseEvent) => {
  e.preventDefault()
  if (!alphaRef.value) return
  const containerWidth = alphaRef.value.clientWidth
  const xOffset = alphaRef.value.getBoundingClientRect().left + window.pageXOffset
  const left = e.pageX - xOffset
  let a

  if (left < 0) a = 0
  else if (left > containerWidth) a = 1
  else a = Math.round(left * 100 / containerWidth) / 100

  if (color.value.a !== a) {
    emit('colorChange', {
      r: color.value.r,
      g: color.value.g,
      b: color.value.b,
      a: a,
    })
  }
}

const unbindEventListeners = () => {
  window.removeEventListener('mousemove', handleChange)
  window.removeEventListener('mouseup', unbindEventListeners)
}
const handleMouseDown = (e: MouseEvent) => {
  handleChange(e)
  window.addEventListener('mousemove', handleChange)
  window.addEventListener('mouseup', unbindEventListeners)
}
onUnmounted(unbindEventListeners)
</script>
