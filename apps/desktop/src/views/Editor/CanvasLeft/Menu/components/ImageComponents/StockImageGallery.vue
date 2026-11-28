<template>
  <div class="flex h-full flex-col">
    <!-- The search (Enter runs it) and where to search -->
    <div :class="cn(PANEL_BAR_CLASS, 'gap-2')">
      <PropSearch v-model="searchQuery" placeholder="Search stock images" @submit="performSearch" />
      <PropSelect
        class="w-[92px] flex-none"
        trigger-class="h-7"
        aria-label="Image source"
        :model-value="selectedSource"
        :options="SOURCE_OPTIONS"
        @update:model-value="(value) => handleSourceChange(String(value))"
      />
    </div>

    <!-- The results, loading more near the end -->
    <div ref="scrollContainer" class="min-h-0 flex-1 overflow-y-auto px-4 py-3" @scroll="handleScroll">
      <div v-if="loading && images.length === 0" class="flex justify-center py-12">
        <Loader2 class="h-4 w-4 animate-spin text-prop-icon" />
      </div>
      <div v-else-if="images.length" class="grid grid-cols-2 gap-2">
        <button
          v-for="image in images"
          :key="image.id"
          type="button"
          :class="THUMB_CLASS"
          class="group aspect-square"
          :title="image.title || undefined"
          @click="createImage(image)"
        >
          <img
            :src="image.thumbnail"
            :alt="image.title || 'Stock image'"
            class="h-full w-full object-cover"
            loading="lazy"
          />
          <span class="pointer-events-none absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/60 to-transparent px-1.5 pb-1 pt-3 text-left text-[10px] font-medium capitalize text-white opacity-0 transition-opacity group-hover:opacity-100">
            {{ image.source }}
          </span>
        </button>
      </div>

      <p v-if="loading && images.length > 0" class="py-3 text-center" :class="HINT_CLASS">Loading more…</p>
      <p v-if="error" class="py-6 text-center" :class="HINT_CLASS" role="alert">{{ error }}</p>
      <p v-else-if="images.length === 0 && !loading" class="py-6 text-center" :class="HINT_CLASS">
        Search Unsplash, Pixabay and Flickr for photos.
      </p>
    </div>
  </div>
</template>

<script lang="ts" setup>
import { ref } from 'vue'
import { Loader2 } from '@lucide/vue'
import { HINT_CLASS, PANEL_BAR_CLASS, PropSearch, PropSelect, THUMB_CLASS } from '@/components/PropertyPanel'
import { cn } from '@/lib/utils'
import useHandleCreate from '@/hooks/useHandleCreate'
import usePagedSearch from '@/hooks/usePagedSearch'
import { getFromWorker, resultHasMore, type StockAsset, type WorkerSearchResult } from '@/utils/workerApi'

const { createImageElement } = useHandleCreate()

const SOURCE_OPTIONS = [
  { label: 'All sources', value: 'all' },
  { label: 'Unsplash', value: 'unsplash' },
  { label: 'Pixabay', value: 'pixabay' },
  { label: 'Flickr', value: 'flickr' },
]
const ALL_SOURCES = ['unsplash', 'pixabay', 'flickr']
const PER_PAGE = 20

const searchQuery = ref('')
const selectedSource = ref<string>('all')
const scrollContainer = ref<HTMLDivElement>()

const { items: images, loading, error, search, loadMore } = usePagedSearch<StockAsset>(async (query, page) => {
  const params = new URLSearchParams({ query, page: String(page), per_page: String(PER_PAGE) })
  // One parameter per source: the worker reads ?sources=unsplash&sources=pixabay
  const sources = selectedSource.value === 'all' ? ALL_SOURCES : [selectedSource.value]
  sources.forEach((source) => params.append('sources', source))

  const result = await getFromWorker<WorkerSearchResult & { images?: StockAsset[] }>('/api/images/search', params)
  return { items: result.images ?? [], hasMore: resultHasMore(result, page, PER_PAGE) }
})

const performSearch = () => search(searchQuery.value)

const handleScroll = () => {
  const el = scrollContainer.value
  if (!el) return
  if (el.scrollTop + el.clientHeight >= el.scrollHeight - 100) {
    loadMore()
  }
}

const handleSourceChange = (value: string) => {
  selectedSource.value = value
  if (searchQuery.value.trim()) {
    performSearch()
  }
}

const createImage = async (image: StockAsset) => {
  if (image?.url) {
    createImageElement(image.url)
  }
}
</script>
