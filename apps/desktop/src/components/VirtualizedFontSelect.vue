<template>
  <div class="virtualized-font-select">
    <Popover v-model:open="isOpen">
      <PopoverTrigger as-child>
        <Button
          variant="outline"
          role="combobox"
          :aria-expanded="isOpen"
          :class="cn('h-7 w-full justify-between text-xs border-input', triggerClass)"
        >
          <span class="truncate" :style="triggerStyle">
            {{ pendingFamily ?? modelValue }}
          </span>
          <Loader2 v-if="pendingFamily" class="ml-2 h-3 w-3 shrink-0 animate-spin opacity-60" />
          <ChevronsUpDown v-else class="ml-2 h-3 w-3 shrink-0 opacity-50" />
        </Button>
      </PopoverTrigger>
      <PopoverContent
        class="w-[280px] p-0"
        side="left"
        align="start"
        sticky="always"
        :side-offset="8"
        :collision-padding="COLLISION_PADDING"
      >
        <div class="space-y-1.5 p-2">
          <div class="relative">
            <Search class="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
            <Input
              v-model="filters.search"
              placeholder="Search..."
              class="h-8 border-transparent bg-muted pl-8 text-xs"
              role="searchbox"
              :aria-activedescendant="activeOptionId"
              @keydown="handleSearchKeydown"
            />
          </div>

          <div class="flex items-center gap-1">
            <Select v-model="filters.category">
              <SelectTrigger class="h-7 min-w-0 flex-1 border border-input text-xs">
                <SelectValue placeholder="All Categories" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem v-for="item in CATEGORIES" :key="item.value" :value="item.value" class="text-xs">{{ item.label }}</SelectItem>
              </SelectContent>
            </Select>

            <Button
              variant="outline"
              size="sm"
              class="h-7 w-7 shrink-0 p-0 text-xs font-bold"
              :class="toggleClass(filters.source === 'google')"
              title="Google Fonts only"
              aria-label="Google Fonts only"
              :aria-pressed="filters.source === 'google'"
              @click="toggleSource('google')"
            >
              G
            </Button>
            <Button
              variant="outline"
              size="sm"
              class="h-7 w-7 shrink-0 p-0"
              :class="toggleClass(filters.source === 'custom')"
              title="Custom fonts only"
              aria-label="Custom fonts only"
              :aria-pressed="filters.source === 'custom'"
              @click="toggleSource('custom')"
            >
              <CloudUpload class="!size-3.5" />
            </Button>
            <Button
              variant="outline"
              size="sm"
              class="h-7 w-7 shrink-0 p-0"
              :class="toggleClass(filters.favoritesOnly)"
              title="Favorites only"
              aria-label="Favorites only"
              :aria-pressed="filters.favoritesOnly"
              @click="filters.favoritesOnly = !filters.favoritesOnly"
            >
              <Heart class="!size-3.5" :class="{ 'fill-current': filters.favoritesOnly }" />
            </Button>

            <Popover>
              <PopoverTrigger as-child>
                <Button
                  variant="outline"
                  size="sm"
                  class="relative h-7 w-7 shrink-0 p-0"
                  :class="toggleClass(advancedFilterCount > 0)"
                  title="More filters"
                  aria-label="More filters"
                >
                  <SlidersHorizontal class="!size-3.5" />
                </Button>
              </PopoverTrigger>
              <PopoverContent class="w-[220px] space-y-3 p-3" align="end">
                <div class="space-y-1">
                  <Label class="text-xs font-medium">Subset</Label>
                  <Select v-model="filters.subset">
                    <SelectTrigger class="h-7 border border-input text-xs">
                      <SelectValue placeholder="All Subsets" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem v-for="item in SUBSETS" :key="item.value" :value="item.value" class="text-xs">{{ item.label }}</SelectItem>
                    </SelectContent>
                  </Select>
                </div>

                <div class="space-y-1">
                  <div class="flex justify-between">
                    <Label class="text-xs font-medium">Min Variants</Label>
                    <span class="text-xs text-muted-foreground">{{ filters.minVariants }}</span>
                  </div>
                  <Slider v-model="minVariantsArray" :min="1" :max="18" :step="1" class="py-1" />
                </div>
              </PopoverContent>
            </Popover>
          </div>

          <button
            type="button"
            class="flex w-full items-center gap-2.5 rounded-md border border-dashed px-2.5 py-1.5 text-left transition-colors hover:bg-accent focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
            :class="isDraggingFile ? 'border-primary/40 bg-accent' : 'border-border'"
            :disabled="isImporting"
            @click="fileInputRef?.click()"
            @dragover.prevent.stop="isDraggingFile = true"
            @dragleave.prevent.stop="isDraggingFile = false"
            @drop.prevent.stop="handleFileDrop"
          >
            <Loader2 v-if="isImporting" class="h-3.5 w-3.5 shrink-0 animate-spin text-muted-foreground" />
            <Upload v-else class="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
            <span class="min-w-0">
              <span class="block text-xs font-medium leading-tight">{{ isImporting ? 'Importing fonts...' : 'Upload Custom Fonts' }}</span>
              <span class="block text-[10px] leading-tight text-muted-foreground">Drag &amp; drop or browse</span>
            </span>
          </button>
          <input
            ref="fileInputRef"
            class="hidden"
            type="file"
            multiple
            :accept="CUSTOM_FONT_ACCEPT"
            @change="handleFileInput"
          />
        </div>

        <div class="relative border-t">
          <div
            ref="listRef"
            class="font-select-list overflow-y-auto overscroll-contain"
            :style="{ height: LIST_HEIGHT }"
            role="listbox"
            aria-label="Fonts"
            @scroll.passive="handleScroll"
            @mousemove="handleListMouseMove"
          >
            <div class="relative" :style="{ height: `${rows.length * ROW_HEIGHT}px` }">
              <template v-for="{ row, index } in visibleRows" :key="row.key">
                <div
                  v-if="row.kind === 'heading'"
                  class="absolute inset-x-0 flex items-end px-2.5 pb-1 text-[10px] font-medium text-muted-foreground"
                  :class="{ 'border-t': index > 0 }"
                  :style="rowStyle(index)"
                >
                  {{ row.label }}
                </div>
                <div
                  v-else
                  :id="optionId(index)"
                  role="option"
                  :aria-selected="row.family === modelValue"
                  class="group absolute inset-x-1 flex cursor-pointer items-center gap-1.5 rounded-sm pl-1.5 pr-0.5 hover:bg-accent hover:text-accent-foreground"
                  :class="{ 'bg-accent text-accent-foreground': index === activeIndex }"
                  :style="rowStyle(index)"
                  @click="handleSelect(row.family)"
                  @mouseenter="schedulePreload(row.family)"
                  @mouseleave="cancelPreload"
                >
                  <span class="min-w-0 flex-1 truncate text-[13px] leading-normal transition-opacity duration-150" :style="fontStyle(row.family)">
                    {{ row.family }}
                  </span>
                  <Check v-if="row.family === modelValue" class="h-3 w-3 shrink-0" />
                  <button
                    type="button"
                    class="flex h-6 w-6 shrink-0 items-center justify-center rounded-sm text-muted-foreground transition-opacity hover:text-foreground focus-visible:opacity-100 focus-visible:outline-none"
                    :class="favorites.has(row.family) ? 'text-foreground' : index === activeIndex ? '' : 'opacity-0 group-hover:opacity-100'"
                    :title="favorites.has(row.family) ? 'Remove from favorites' : 'Add to favorites'"
                    :aria-label="favorites.has(row.family) ? `Remove ${row.family} from favorites` : `Add ${row.family} to favorites`"
                    tabindex="-1"
                    @click.stop="toggleFavorite(row.family)"
                  >
                    <Heart class="h-3 w-3" :class="{ 'fill-current': favorites.has(row.family) }" />
                  </button>
                </div>
              </template>
            </div>

            <div v-if="!rows.length" class="absolute inset-0 flex flex-col items-center justify-center gap-1 text-xs text-muted-foreground">
              No fonts found
              <Button v-if="hasActiveFilters" variant="ghost" size="sm" class="h-6 text-xs" @click="resetFilters">Reset filters</Button>
            </div>
          </div>
        </div>
      </PopoverContent>
    </Popover>
  </div>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, reactive, ref, useId, watch } from 'vue'
import { storeToRefs } from 'pinia'
import { useElementSize } from '@vueuse/core'
import { ArrowUp, Check, ChevronsUpDown, CloudUpload, Heart, Loader2, Search, SlidersHorizontal, Upload } from 'lucide-vue-next'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Slider } from '@/components/ui/slider'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from '@/components/ui/popover'
import { getGoogleFont } from '@/configs/fonts'
import useCustomFontImport, { CUSTOM_FONT_ACCEPT } from '@/hooks/useCustomFontImport'
import useFontPreferences from '@/hooks/useFontPreferences'
import { useMainStore, useTemplatesStore } from '@/store'
import { collectTemplateFonts } from '@/store/modules/template'
import { buildFontRows, DEFAULT_FONT_FILTERS, type FontSource } from '@/utils/fontLibrary'
import { getFontPreview, requestFontPreviews } from '@/utils/fontPreview'
import { quoteFontFamily } from '@/utils/googleFonts'
import { cn } from '@/lib/utils'

const CATEGORIES = [
  { value: 'all', label: 'All Categories' },
  { value: 'serif', label: 'Serif' },
  { value: 'sans-serif', label: 'Sans Serif' },
  { value: 'display', label: 'Display' },
  { value: 'handwriting', label: 'Handwriting' },
  { value: 'monospace', label: 'Monospace' },
]

const SUBSETS = [
  { value: 'all', label: 'All Subsets' },
  { value: 'latin', label: 'Latin' },
  { value: 'latin-ext', label: 'Latin Extended' },
  { value: 'cyrillic', label: 'Cyrillic' },
  { value: 'cyrillic-ext', label: 'Cyrillic Extended' },
  { value: 'greek', label: 'Greek' },
  { value: 'greek-ext', label: 'Greek Extended' },
  { value: 'vietnamese', label: 'Vietnamese' },
  { value: 'korean', label: 'Korean' },
  { value: 'japanese', label: 'Japanese' },
  { value: 'chinese-simplified', label: 'Chinese Simplified' },
  { value: 'chinese-traditional', label: 'Chinese Traditional' },
  { value: 'thai', label: 'Thai' },
  { value: 'devanagari', label: 'Devanagari' },
  { value: 'arabic', label: 'Arabic' },
  { value: 'hebrew', label: 'Hebrew' },
  { value: 'bengali', label: 'Bengali' },
  { value: 'tamil', label: 'Tamil' },
  { value: 'telugu', label: 'Telugu' },
]

const ROW_HEIGHT = 32
const OVERSCAN = 6
// The titlebar (32px, z-index 1000) paints over the popover, so keep clear of it.
// A module constant: a fresh object on every render would make the popover
// recompute its position on every list scroll.
const COLLISION_PADDING = { top: 40, right: 8, bottom: 8, left: 8 }
// Sized from the window alone. Reading the popover's own available height creates
// a loop (height -> position -> available height), and the variable does not
// exist on the first paint, which made the list open at its full 62,000px.
const LIST_HEIGHT = 'clamp(160px, calc(100vh - 210px), 320px)'
// Hovering a row this long signals intent, so its full font starts downloading
const PRELOAD_DELAY = 150
// A slow font must not hold up the edit: it applies now and re-measures on arrival
const APPLY_TIMEOUT = 4000

const props = defineProps<{
  modelValue: string
  // Variant to have ready before the font is applied, e.g. "700italic"
  variant?: string
  // Extra classes for the trigger button (the right sidebar's compact look)
  triggerClass?: string
}>()

const emit = defineEmits<{
  'update:modelValue': [value: string]
}>()

const mainStore = useMainStore()
const templatesStore = useTemplatesStore()
const { canvasObject, customFonts } = storeToRefs(mainStore)
const { favorites, toggleFavorite, getRecentFonts, addRecentFont } = useFontPreferences()
const { isImporting, importFontFiles } = useCustomFontImport()

const isOpen = ref(false)
const filters = reactive({ ...DEFAULT_FONT_FILTERS })
const projectFonts = ref<string[]>([])
const listRef = ref<HTMLElement | null>(null)
const fileInputRef = ref<HTMLInputElement | null>(null)
const isDraggingFile = ref(false)
const scrollTop = ref(0)
const activeIndex = ref(-1)
const pendingFamily = ref<string | null>(null)
const baseId = useId()

const { height: listHeight } = useElementSize(listRef)

const customFamilies = computed(() => customFonts.value.map((font) => font.family).sort((a, b) => a.localeCompare(b)))
const customFamilySet = computed(() => new Set(customFamilies.value))

const rows = computed(() => isOpen.value
  ? buildFontRows({
    projectFonts: projectFonts.value,
    customFonts: customFamilies.value,
    favorites: favorites.value,
    filters,
  })
  : [])

const visibleRows = computed(() => {
  const start = Math.max(0, Math.floor(scrollTop.value / ROW_HEIGHT) - OVERSCAN)
  const end = Math.min(rows.value.length, Math.ceil((scrollTop.value + (listHeight.value || 320)) / ROW_HEIGHT) + OVERSCAN)
  return rows.value.slice(start, end).map((row, offset) => ({ row, index: start + offset }))
})

const advancedFilterCount = computed(() =>
  Number(filters.subset !== DEFAULT_FONT_FILTERS.subset) + Number(filters.minVariants !== DEFAULT_FONT_FILTERS.minVariants),
)

const hasActiveFilters = computed(() => (
  advancedFilterCount.value > 0
  || filters.category !== DEFAULT_FONT_FILTERS.category
  || filters.source !== DEFAULT_FONT_FILTERS.source
  || filters.favoritesOnly
))

const minVariantsArray = computed({
  get: () => [filters.minVariants],
  set: ([value]) => {
    filters.minVariants = value
  },
})

const activeOptionId = computed(() => activeIndex.value >= 0 ? optionId(activeIndex.value) : undefined)
const optionId = (index: number) => `${baseId}-font-${index}`

const toggleClass = (active: boolean) => active ? 'bg-secondary text-foreground ring-1 ring-primary/40' : 'text-muted-foreground'
const rowStyle = (index: number) => ({ height: `${ROW_HEIGHT}px`, transform: `translateY(${index * ROW_HEIGHT}px)` })

const isPreviewedFont = (family: string) => Boolean(getGoogleFont(family)) && !customFamilySet.value.has(family)

const fontStyle = (family: string) => {
  if (!isPreviewedFont(family)) return { fontFamily: quoteFontFamily(family) }
  const preview = getFontPreview(family)
  if (preview === undefined) return { opacity: 0.45 }
  return preview ? { fontFamily: quoteFontFamily(preview) } : undefined
}

// The full font may still be loading while it is pending, the preview is not
const triggerStyle = computed(() => {
  const family = pendingFamily.value ?? props.modelValue
  if (!family) return undefined
  return { fontFamily: quoteFontFamily((pendingFamily.value && getFontPreview(family)) || family) }
})

const toggleSource = (source: FontSource) => {
  filters.source = filters.source === source ? 'all' : source
}

const resetFilters = () => {
  Object.assign(filters, { ...DEFAULT_FONT_FILTERS, search: filters.search })
}

const handleScroll = (event: Event) => {
  scrollTop.value = (event.target as HTMLElement).scrollTop
}

const scrollToTop = () => {
  listRef.value?.scrollTo({ top: 0, behavior: 'smooth' })
}

const resetScroll = () => {
  scrollTop.value = 0
  if (listRef.value) listRef.value.scrollTop = 0
}

const refreshProjectFonts = () => {
  const used = collectTemplateFonts(templatesStore.templates).map((font) => font.family)
  const recent = getRecentFonts(templatesStore.templateId)
  projectFonts.value = Array.from(new Set([...recent, ...used, props.modelValue])).filter(Boolean)
}

watch(isOpen, (open) => {
  if (open) {
    refreshProjectFonts()
    scrollTop.value = 0
    return
  }
  filters.search = ''
  activeIndex.value = -1
  cancelPreload()
})

// Search highlights the top match so Enter picks it. Toggling a favorite also
// changes the rows, but should not move the highlight or the scroll position.
watch(() => [filters.search, filters.category, filters.source, filters.favoritesOnly, filters.subset, filters.minVariants], () => {
  resetScroll()
  activeIndex.value = filters.search.trim() ? rows.value.findIndex((row) => row.kind === 'font') : -1
})

// Only rows in view fetch anything, so scrolling past fonts costs nothing
watch(visibleRows, (visible) => {
  const families = Array.from(new Set(visible.flatMap(({ row }) => row.kind === 'font' ? [row.family] : [])))
  requestFontPreviews(families.filter(isPreviewedFont))
  families.filter((family) => customFamilySet.value.has(family)).forEach((family) => mainStore.ensureFontLoaded(family))
})

let preloadTimer: ReturnType<typeof setTimeout> | undefined

const cancelPreload = () => clearTimeout(preloadTimer)

const schedulePreload = (family: string) => {
  cancelPreload()
  preloadTimer = setTimeout(() => mainStore.ensureFontLoaded(family, props.variant), PRELOAD_DELAY)
}

onBeforeUnmount(cancelPreload)

let selectRequest = 0

const handleSelect = async (family: string) => {
  isOpen.value = false
  addRecentFont(templatesStore.templateId, family)

  const request = ++selectRequest
  pendingFamily.value = family
  await Promise.race([
    mainStore.ensureFontLoaded(family, props.variant),
    new Promise((resolve) => setTimeout(resolve, APPLY_TIMEOUT)),
  ])
  if (request !== selectRequest) return

  pendingFamily.value = null
  emit('update:modelValue', family)
}

// The handlers apply to whatever is selected when they run, so a font still
// loading must not land on an object picked in the meantime.
watch(canvasObject, () => {
  if (!pendingFamily.value) return
  selectRequest++
  pendingFamily.value = null
})

const moveActive = (delta: number) => {
  let index = activeIndex.value
  do {
    index += delta
  } while (rows.value[index]?.kind === 'heading')

  const row = rows.value[index]
  if (row?.kind !== 'font') return
  activeIndex.value = index
  schedulePreload(row.family)

  const list = listRef.value
  if (!list) return
  const top = index * ROW_HEIGHT
  if (top < list.scrollTop) list.scrollTop = Math.max(0, top - ROW_HEIGHT)
  else if (top + ROW_HEIGHT > list.scrollTop + list.clientHeight) list.scrollTop = top + ROW_HEIGHT - list.clientHeight
}

const handleSearchKeydown = (event: KeyboardEvent) => {
  if (event.key === 'Escape') return
  // Keep typing and arrow keys away from the canvas hotkeys
  event.stopPropagation()

  if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
    event.preventDefault()
    moveActive(event.key === 'ArrowDown' ? 1 : -1)
  } else if (event.key === 'Enter') {
    event.preventDefault()
    const row = rows.value[activeIndex.value]
    if (row?.kind === 'font') handleSelect(row.family)
  }
}

// Rows moving under a still pointer fire mouse events too, which must not take
// the highlight away from the keyboard.
let lastPointer = { x: -1, y: -1 }
const handleListMouseMove = (event: MouseEvent) => {
  if (event.clientX === lastPointer.x && event.clientY === lastPointer.y) return
  lastPointer = { x: event.clientX, y: event.clientY }
  activeIndex.value = -1
}

const importFiles = async (files: File[]) => {
  await importFontFiles(files)
  resetScroll()
}

const handleFileDrop = (event: DragEvent) => {
  isDraggingFile.value = false
  importFiles(Array.from(event.dataTransfer?.files ?? []))
}

const handleFileInput = async (event: Event) => {
  const input = event.target as HTMLInputElement
  await importFiles(Array.from(input.files ?? []))
  input.value = ''
}

// Have the current font ready so the trigger label renders in it
watch(() => props.modelValue, (family) => {
  if (family) mainStore.ensureFontLoaded(family, props.variant)
}, { immediate: true })
</script>

<style scoped>
.virtualized-font-select {
  width: 100%;
}

.font-select-list {
  scrollbar-width: none;
}

.font-select-list::-webkit-scrollbar {
  display: none;
}
</style>
