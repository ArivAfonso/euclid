<template>
  <div class="flex h-full flex-col">
    <div :class="PANEL_BAR_CLASS">
      <PropSearch v-model="searchQuery" placeholder="Search company logos" />
    </div>

    <!-- The color logos are added in -->
    <div class="flex shrink-0 items-center gap-2 border-b border-prop-divider px-4 py-2">
      <span class="text-[11px] text-prop-label select-none">Color</span>
      <div :class="SEGMENTED_CLASS" class="flex-1" role="radiogroup" aria-label="Logo color">
        <button
          v-for="theme in THEMES"
          :key="theme.value"
          type="button"
          role="radio"
          :aria-checked="colorTheme === theme.value"
          :data-active="colorTheme === theme.value || undefined"
          :class="SEGMENT_CLASS"
          @click="colorTheme = theme.value"
        >{{ theme.label }}</button>
      </div>
    </div>

    <!-- Logo grid -->
    <div ref="scrollContainer" class="min-h-0 flex-1 overflow-y-auto px-4 py-3">
      <div v-if="loading" class="flex justify-center pb-3">
        <Loader2 class="h-4 w-4 animate-spin text-prop-icon" />
      </div>
      <div class="grid grid-cols-4 gap-1">
        <button
          v-for="logo in filteredLogos"
          :key="logo.slug"
          type="button"
          class="logo-item flex min-w-0 flex-col items-center gap-1 rounded-[5px] p-1 text-prop-label transition-colors hover:bg-prop-hover hover:text-prop-value focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-inset focus-visible:ring-prop-border-strong"
          :title="logo.title"
          @click="createLogo(logo)"
        >
          <!-- On a backdrop the chosen color shows up on -->
          <span class="flex aspect-square w-full items-center justify-center rounded-[5px] p-2.5" :class="TILE_BACKDROPS[colorTheme]">
            <span class="logo-svg flex h-full w-full items-center justify-center text-black" :style="getSvgStyle(logo)" v-html="logo.svg"></span>
          </span>
          <span class="w-full truncate text-center text-[10px] leading-3">{{ logo.title }}</span>
        </button>
      </div>

      <p v-if="filteredLogos.length === 0 && !loading" class="py-6 text-center" :class="HINT_CLASS">
        <template v-if="searchQuery">No logos match "{{ searchQuery }}".</template>
        <template v-else>Start typing to search for company logos.</template>
      </p>
    </div>
  </div>
</template>

<script lang="ts" setup>
import { ref, computed } from 'vue'
import * as simpleIcons from 'simple-icons'
import { Loader2 } from 'lucide-vue-next'
import { HINT_CLASS, PANEL_BAR_CLASS, PropSearch, SEGMENTED_CLASS, SEGMENT_CLASS } from '@/components/PropertyPanel'
import useCanvas from '@/views/Canvas/useCanvas'
import { loadSVGFromString, Group } from 'fabric'

const scrollContainer = ref<HTMLDivElement>()
const loading = ref(false)
const searchQuery = ref('')
type LogoTheme = 'brand' | 'black' | 'white'
const colorTheme = ref<LogoTheme>('brand')

const THEMES: { value: LogoTheme; label: string }[] = [
  { value: 'brand', label: 'Brand' },
  { value: 'black', label: 'Black' },
  { value: 'white', label: 'White' },
]

/** Behind each preview, so black and white logos stay visible in both themes */
const TILE_BACKDROPS: Record<LogoTheme, string> = {
  brand: 'bg-prop-box',
  black: 'bg-neutral-100',
  white: 'bg-neutral-800',
}

interface SimpleIcon {
  title: string
  slug: string
  hex: string
  svg: string
  path: string
  source?: string
  guidelines?: string
  license?: {
    type: string
    url: string
  }
}

interface LogoItem {
  title: string
  slug: string
  hex: string
  svg: string
  path: string
}

// Get all simple icons
const allLogos = computed<LogoItem[]>(() => {
  const logos: LogoItem[] = []
  
  for (const key in simpleIcons) {
    if (key.startsWith('si')) {
      const icon = (simpleIcons as any)[key] as SimpleIcon
      logos.push({
        title: icon.title,
        slug: icon.slug,
        hex: icon.hex,
        svg: icon.svg,
        path: icon.path
      })
    }
  }
  
  return logos.sort((a, b) => a.title.localeCompare(b.title))
})

// Filter logos based on search query
const filteredLogos = computed(() => {
  if (!searchQuery.value.trim()) {
    // Return first 100 logos when no search query
    return allLogos.value.slice(0, 100)
  }
  
  const query = searchQuery.value.toLowerCase()
  return allLogos.value.filter(logo => 
    logo.title.toLowerCase().includes(query) ||
    logo.slug.toLowerCase().includes(query)
  ).slice(0, 100) // Limit to 100 results for performance
})

const getSvgStyle = (logo: LogoItem) => {
  let filter = ''
  
  if (colorTheme.value === 'brand') {
    // Use the brand color for stroke
    filter = `invert(0)`
    return {
      color: `#${logo.hex}`,
      filter: `drop-shadow(0 0 0 #${logo.hex})`,
      strokeWidth: '0.5',
    } as any
  } else if (colorTheme.value === 'black') {
    filter = `invert(0) brightness(0)`
  } else if (colorTheme.value === 'white') {
    filter = `invert(1)`
  }
  
  return {
    filter,
    strokeWidth: '0.5',
  }
}

const createLogo = async (logo: LogoItem) => {
  const [canvas] = useCanvas()
  if (!canvas) return

  try {
    loading.value = true
    
    // Load SVG from string
    const { objects, options } = await loadSVGFromString(logo.svg)
    
    if (objects && objects.length > 0) {
      // Filter out null objects
      const validObjects = objects.filter(obj => obj !== null)
      
      if (validObjects.length === 0) return
      
      // Apply color theme to all objects
      validObjects.forEach(obj => {
        if (obj) {
          if (colorTheme.value === 'brand') {
            obj.set({
              fill: `#${logo.hex}`,
              stroke: `#${logo.hex}`,
              strokeWidth: 0,
            })
          } else if (colorTheme.value === 'black') {
            obj.set({
              fill: '#000000',
              stroke: '#000000',
              strokeWidth: 0,
            })
          } else if (colorTheme.value === 'white') {
            obj.set({
              fill: '#ffffff',
              stroke: '#ffffff',
              strokeWidth: 0,
            })
          }
        }
      })
      
      // Create a group from all objects
      const group = new Group(validObjects)
      
      // Scale to reasonable size (max 200px)
      const maxSize = 200
      const scale = Math.min(
        maxSize / (group.width || 1),
        maxSize / (group.height || 1)
      )
      group.scale(scale)
      
      // Center on canvas
      canvas.add(group)
      canvas.centerObject(group)
      canvas.setActiveObject(group)
      canvas.renderAll()
    }
  } catch (error) {
    console.error('Error creating logo:', error)
  } finally {
    loading.value = false
  }
}
</script>

<style scoped>
.logo-svg :deep(svg) {
  width: 100%;
  height: 100%;
}

.logo-svg :deep(svg *) {
  stroke: currentColor !important;
  fill: currentColor !important;
  stroke-width: 0.5px !important;
}
</style>
