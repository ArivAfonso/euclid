<template>
  <div class="flex h-full flex-col">
    <!-- The search (Enter runs it) -->
    <div :class="PANEL_BAR_CLASS">
      <PropSearch v-model="searchQuery" placeholder="Search icons" @submit="performSearch" />
    </div>

    <!-- The results, loading more near the end -->
    <div ref="scrollContainer" class="min-h-0 flex-1 overflow-y-auto px-4 py-3" @scroll="handleScroll">
      <div v-if="loading && icons.length === 0" class="flex justify-center py-12">
        <Loader2 class="h-4 w-4 animate-spin text-prop-icon" />
      </div>
      <div v-else-if="icons.length" class="grid grid-cols-4 gap-1">
        <button
          v-for="icon in icons"
          :key="icon.id"
          type="button"
          class="flex min-w-0 flex-col items-center gap-1 rounded-[5px] p-1 text-prop-label transition-colors hover:bg-prop-hover hover:text-prop-value focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-inset focus-visible:ring-prop-border-strong"
          :title="icon.title || undefined"
          @click="createIcon(icon)"
        >
          <span class="flex aspect-square w-full items-center justify-center p-2">
            <img
              :src="icon.thumbnail"
              :alt="icon.title || 'Icon'"
              loading="lazy"
              class="icon-image h-full w-full object-contain"
            />
          </span>
          <span class="w-full truncate text-center text-[10px] leading-3">{{ icon.title }}</span>
        </button>
      </div>

      <p v-if="loading && icons.length > 0" class="py-3 text-center" :class="HINT_CLASS">Loading more…</p>
      <p v-if="icons.length === 0 && !loading" class="py-6 text-center" :class="HINT_CLASS">
        Search for an icon to add it to the page.
      </p>
    </div>
  </div>
</template>

<script lang="ts" setup>
import { ref } from 'vue'
import { Loader2 } from 'lucide-vue-next'
import { HINT_CLASS, PANEL_BAR_CLASS, PropSearch } from '@/components/PropertyPanel'
import useHandleCreate from '@/hooks/useHandleCreate'

const CF_WORKERS_API = import.meta.env.VITE_CF_WORKERS_API || 'http://localhost:8787'

const { createImageElement } = useHandleCreate()

const searchQuery = ref('')
const loading = ref(false)
const icons = ref<any[]>([])
const currentPage = ref(1)
const totalPages = ref(1)
const scrollContainer = ref<HTMLDivElement>()

const performSearch = async () => {
  if (!searchQuery.value.trim()) return

  loading.value = true
  currentPage.value = 1

  try {
    const params = new URLSearchParams({
      query: searchQuery.value.trim(),
      page: String(currentPage.value),
      per_page: '30',
    })

    const response = await fetch(`${CF_WORKERS_API}/api/icons/search?${params}`)
    const data = await response.json()

    if (data.success && data.result) {
      icons.value = data.result.icons || []
      totalPages.value = Math.ceil((data.result.total || 0) / 30)
    }
  } catch (error) {
    console.error('Icon search failed:', error)
    icons.value = []
  } finally {
    loading.value = false
  }
}

const loadMore = async () => {
  if (loading.value || currentPage.value >= totalPages.value) return
  if (!searchQuery.value.trim()) return

  loading.value = true
  currentPage.value++

  try {
    const params = new URLSearchParams({
      query: searchQuery.value.trim(),
      page: String(currentPage.value),
      per_page: '30',
    })

    const response = await fetch(`${CF_WORKERS_API}/api/icons/search?${params}`)
    const data = await response.json()

    if (data.success && data.result) {
      icons.value = [...icons.value, ...(data.result.icons || [])]
    }
  } catch (error) {
    console.error('Icon load more failed:', error)
  } finally {
    loading.value = false
  }
}

const handleScroll = () => {
  const el = scrollContainer.value
  if (!el) return
  if (el.scrollTop + el.clientHeight >= el.scrollHeight - 100) {
    loadMore()
  }
}

const createIcon = async (icon: any) => {
  if (icon?.url) {
    createImageElement(icon.url)
  }
}
</script>

<style scoped>
/* Icons come as black glyphs: drawn in the panel's icon tone */
.icon-image {
  filter: brightness(0) saturate(100%) invert(0);
  opacity: 0.8;
}
.dark .icon-image {
  filter: brightness(0) saturate(100%) invert(1);
}
</style>
