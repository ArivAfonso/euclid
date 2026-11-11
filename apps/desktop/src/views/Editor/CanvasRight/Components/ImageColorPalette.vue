<template>
  <!-- The image's main colors: click one to copy its hex -->
  <PanelSection title="Image colors">
    <template #actions>
      <PropIconButton
        :label="copiedPalette ? 'Gradient CSS copied' : 'Copy as CSS gradient'"
        :disabled="isLoading || colors.length === 0"
        @click="copyPaletteCSS"
      >
        <component :is="copiedPalette ? Check : Pipette" />
      </PropIconButton>
      <PropIconButton label="Refresh colors" :disabled="isLoading" @click="refreshPalette">
        <RefreshCw :class="{ 'animate-spin': isLoading }" />
      </PropIconButton>
    </template>

    <div v-if="isLoading" class="flex h-6 gap-1">
      <div v-for="i in 8" :key="i" class="flex-1 animate-pulse rounded-[5px] bg-prop-box" />
    </div>

    <TooltipProvider v-else-if="colors.length > 0" :delay-duration="200">
      <div class="flex h-6 gap-1">
        <Tooltip v-for="color in colors" :key="color">
          <TooltipTrigger as-child>
            <button
              type="button"
              class="group relative flex-1 rounded-[5px] ring-1 ring-inset ring-black/10 transition-transform hover:z-10 hover:scale-110 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/50 dark:ring-white/15"
              :style="{ backgroundColor: color }"
              :aria-label="`Copy ${color}`"
              @click="copyToClipboard(color)"
            >
              <component
                :is="copiedColor === color ? Check : Copy"
                class="pointer-events-none absolute inset-0 m-auto h-3 w-3 text-white opacity-0 drop-shadow transition-opacity group-hover:opacity-100"
                :class="copiedColor === color && 'opacity-100'"
              />
            </button>
          </TooltipTrigger>
          <TooltipContent class="px-2 py-1 text-xs">
            <span class="font-mono">{{ color }}</span>
          </TooltipContent>
        </Tooltip>
      </div>
    </TooltipProvider>

    <p v-else class="text-[11px] text-prop-dim">No colors found</p>
  </PanelSection>
</template>

<script lang="ts" setup>
import { ref, computed, onMounted, watch } from 'vue'
import { storeToRefs } from 'pinia'
import { useMainStore } from '@/store'
import { PanelSection, PropIconButton } from '@/components/PropertyPanel'
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip'
import { RefreshCw, Copy, Check, Pipette } from 'lucide-vue-next'
import { extractColorsFromImage } from '@/utils/colorExtraction'
import type { Image as FabricImage } from 'fabric'

const mainStore = useMainStore()
const { canvasObject } = storeToRefs(mainStore)

const colors = ref<string[]>([])
const isLoading = ref(false)
const copiedColor = ref<string | null>(null)
const copiedPalette = ref(false)

const handleElement = computed(() => canvasObject.value as FabricImage)

const extractColors = async () => {
  if (!handleElement.value) return
  isLoading.value = true
  try {
    const imageSrc = handleElement.value.originSrc
      ? handleElement.value.originSrc
      : handleElement.value.getSrc()
    const result = await extractColorsFromImage(imageSrc, 8)
    colors.value = result
  } catch (error) {
    console.error('Error extracting colors:', error)
    colors.value = []
  } finally {
    isLoading.value = false
  }
}

const refreshPalette = () => extractColors()

const copyToClipboard = async (color: string) => {
  try {
    await navigator.clipboard.writeText(color)
    copiedColor.value = color
    setTimeout(() => (copiedColor.value = null), 1800)
  } catch { /* clipboard unavailable */ }
}

const copyPaletteCSS = async () => {
  const gradient = `background: linear-gradient(to right, ${colors.value.join(', ')});`
  try {
    await navigator.clipboard.writeText(gradient)
    copiedPalette.value = true
    setTimeout(() => (copiedPalette.value = false), 1800)
  } catch { /* clipboard unavailable */ }
}

onMounted(() => extractColors())

watch(() => handleElement.value?.id, () => {
  colors.value = []
  extractColors()
})
</script>

