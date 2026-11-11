<template>
  <div class="gif-style-panel">
    <ElementPosition />

    <PanelSection title="Animation">
      <template #actions>
        <PropIconButton :label="isPlaying ? 'Pause' : 'Play'" @click="togglePlayback">
          <Pause v-if="isPlaying" />
          <Play v-else />
        </PropIconButton>
        <PropIconButton label="Restart" @click="restartAnimation"><RotateCcw /></PropIconButton>
        <FileInput @change="(files: FileList) => replaceGif(files)">
          <button type="button" :class="ICON_BUTTON_CLASS" title="Replace GIF" aria-label="Replace GIF"><ImageUp /></button>
        </FileInput>
        <PropIconButton label="Reset" @click="resetGif"><Undo2 /></PropIconButton>
      </template>

      <PropRow label="Speed">
        <PropSlider
          :model-value="playbackSpeed"
          :min="0.25"
          :max="4"
          :step="0.25"
          :precision="2"
          suffix="×"
          @update:model-value="(val) => (playbackSpeed = val)"
          @commit="commitPlaybackSpeed"
        />
        <template #trailing><span class="w-6" /></template>
      </PropRow>
      <PropRow label="Corners">
        <PropNumber
          :icon="SquareRoundCorner"
          title="Corner radius"
          :min="0"
          :max="maxCornerRadius"
          :disabled="maxCornerRadius <= 0"
          :model-value="cornerRadius"
          @update:model-value="(val) => (cornerRadius = val)"
          @commit="commitCornerRadius"
        />
        <span class="flex-1" />
        <template #trailing><span class="w-6" /></template>
      </PropRow>
      <PropRow label="Autoplay">
        <Switch :class="SMALL_SWITCH_CLASS" :checked="autoplay" aria-label="Autoplay when added" @update:checked="setAutoplay" />
      </PropRow>
    </PanelSection>

    <ElementOpacity />
    <ElementStroke />
    <ElementShadow :hasShadow="hasShadow" />
  </div>
</template>

<script lang="ts" setup>
import { ref, computed, watch } from 'vue'
import { storeToRefs } from 'pinia'
import { useMainStore, useTemplatesStore } from '@/store'
import { Image as FabricImage } from 'fabric'
import { Play, Pause, RotateCcw, Undo2, ImageUp, SquareRoundCorner } from 'lucide-vue-next'
import { Switch } from '@/components/ui/switch'
import FileInput from '@/components/FileInput.vue'
import { getImageDataURL } from '@/utils/image'
import {
  PanelSection, PropRow, PropNumber, PropSlider, PropIconButton, ICON_BUTTON_CLASS, SMALL_SWITCH_CLASS,
} from '@/components/PropertyPanel'
import useCanvas from '@/views/Canvas/useCanvas'
import ElementPosition from '../Components/ElementPosition.vue'
import ElementOpacity from '../Components/ElementOpacity.vue'
import ElementStroke from '../Components/ElementStroke.vue'
import ElementShadow from '../Components/ElementShadow.vue'

type ExtendedGif = FabricImage & {
  isPlaying?: boolean
  gifAutoplay?: boolean
  playbackSpeed?: number
  pause?: () => void
  resume?: () => void
  restart?: () => void
  togglePlay?: () => void
  setPlaybackSpeed?: (speed: number) => void
  replaceGif?: (src: string) => Promise<void>
  getSrc?: () => string
}

const mainStore = useMainStore()
const templatesStore = useTemplatesStore()
const [canvas] = useCanvas()
const { canvasObject } = storeToRefs(mainStore)

const handleElement = computed(() => canvasObject.value as ExtendedGif | undefined)

const isPlaying = ref(true)
const autoplay = ref(true)
const previewSrc = ref<string | undefined>()
const cornerRadius = ref(0)
const playbackSpeed = ref(1)

const hasShadow = computed(() => !!(handleElement.value as any)?.shadow)

const syncState = () => {
  const el = handleElement.value
  isPlaying.value = el?.isPlaying ?? true
  autoplay.value = el?.gifAutoplay ?? true
  previewSrc.value = typeof el?.getSrc === 'function' ? el.getSrc() : (el as any)?.src
}

const syncCorners = () => {
  cornerRadius.value = Math.round((handleElement.value as any)?.rx ?? 0)
}

const syncPlaybackSpeed = () => {
  playbackSpeed.value = (handleElement.value as any)?.playbackSpeed ?? 1
}

const maxCornerRadius = computed(() => {
  const el = handleElement.value
  if (!el) return 0
  const width = (el as any).width ?? 0
  const height = (el as any).height ?? 0
  if (!width || !height) return 0
  return Math.round(Math.min(width, height) / 2)
})

watch(handleElement, () => {
  syncState()
  syncCorners()
  syncPlaybackSpeed()
}, { immediate: true })

const commitCornerRadius = () => {
  const el = handleElement.value
  if (!el || !canvas) return
  const r = Math.max(0, Math.min(Math.round(cornerRadius.value), maxCornerRadius.value))
  cornerRadius.value = r
  templatesStore.modifedElement(el, { rx: r, ry: r, dirty: true })
}

const commitPlaybackSpeed = () => {
  const el = handleElement.value as ExtendedGif | undefined
  if (!el) return
  const s = Math.max(0.25, Math.min(4, playbackSpeed.value))
  playbackSpeed.value = s
  el.setPlaybackSpeed?.(s)
  templatesStore.modifedElement(el, { playbackSpeed: s })
}

const togglePlayback = () => {
  const el = handleElement.value
  if (!el) return
  if (isPlaying.value) {
    el.pause?.()
    isPlaying.value = false
  } else {
    el.resume?.()
    isPlaying.value = true
  }
}

const restartAnimation = () => {
  const el = handleElement.value
  if (!el) return
  el.restart?.()
  isPlaying.value = true
}

const setAutoplay = (value: boolean) => {
  const el = handleElement.value
  if (!el || !canvas) return
  autoplay.value = value
  templatesStore.modifedElement(el, { gifAutoplay: value })
  if (!value && isPlaying.value) {
    el.pause?.()
    isPlaying.value = false
  }
}

const replaceGif = (files: FileList) => {
  const file = files[0]
  const el = handleElement.value
  if (!file || !el) return
  getImageDataURL(file).then(async (dataURL) => {
    await el.replaceGif?.(dataURL)
    templatesStore.updateElement({ id: (el as any).id, props: { src: dataURL } })
    syncState()
  })
}

const resetGif = () => {
  const el = handleElement.value
  if (!el || !canvas) return
  const props = {
    flipX: false,
    flipY: false,
    angle: 0,
    opacity: 1,
    rx: 0,
    ry: 0,
    playbackSpeed: 1,
    dirty: true,
  }
  el.set(props)
  el.setCoords()
  canvas.renderAll()
  templatesStore.modifedElement(el, props)
  ;(el as ExtendedGif).setPlaybackSpeed?.(1)
  cornerRadius.value = 0
  playbackSpeed.value = 1
}
</script>

<style lang="scss" scoped>
</style>
