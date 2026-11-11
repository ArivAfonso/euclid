<template>
  <div class="flex h-full flex-col">
    <!-- Title, count, and the actions -->
    <div :class="cn(PANEL_BAR_CLASS, 'gap-1.5')">
      <h3 class="text-[11px] font-semibold text-prop-title select-none">Uploads</h3>
      <span v-if="uploadedImages.length" class="text-[11px] tabular-nums text-prop-label select-none">{{ uploadedImages.length }}</span>
      <span class="flex-1" />
      <button
        v-if="uploadedImages.length > 0"
        type="button"
        :class="ICON_BUTTON_CLASS"
        title="Clear all uploads"
        aria-label="Clear all uploads"
        @click="clearAllImages"
      >
        <Trash2 />
      </button>
      <FileInput @change="(files: FileList) => drawImage(files)">
        <button type="button" :class="ICON_BUTTON_CLASS" title="Upload image" aria-label="Upload image">
          <Plus />
        </button>
      </FileInput>
    </div>

    <div class="min-h-0 flex-1 overflow-y-auto px-4 py-3">
      <div v-if="filteredUploadedImages.length === 0" class="flex h-full flex-col items-center justify-center gap-1 px-4 text-center">
        <ImageIcon class="mb-2 h-8 w-8 stroke-[1.25] text-prop-dim" />
        <p class="text-[11px] font-medium text-prop-value select-none">No uploads yet</p>
        <p :class="HINT_CLASS">Images you upload show here, on every page.</p>
        <FileInput class="mt-3" @change="(files: FileList) => drawImage(files)">
          <button type="button" :class="RED_BUTTON_CLASS">
            <Upload />
            <span>Upload image</span>
          </button>
        </FileInput>
      </div>

      <template v-else>
        <div class="grid grid-cols-2 gap-2">
          <div v-for="image in filteredUploadedImages" :key="image" class="group relative min-w-0">
            <button
              type="button"
              :class="THUMB_CLASS"
              class="aspect-square w-full"
              aria-label="Add to the page"
              @click="addImageToCanvas(image)"
            >
              <img :src="image" alt="" class="h-full w-full object-cover" />
            </button>
            <button
              type="button"
              class="absolute right-1 top-1 flex h-5 w-5 items-center justify-center rounded-[4px] bg-black/60 text-white opacity-0 transition-opacity hover:bg-black/80 focus-visible:opacity-100 focus-visible:outline-none group-hover:opacity-100"
              title="Remove from uploads"
              aria-label="Remove from uploads"
              @click.stop="removeImage(image)"
            >
              <X class="h-3 w-3 stroke-[2]" />
            </button>
          </div>
        </div>
        <p class="mt-3" :class="HINT_CLASS">Click an image to add it to the page.</p>
      </template>
    </div>
  </div>
</template>

<script lang="ts" setup>
import { ref, computed, onMounted, onBeforeUnmount, watch } from 'vue'
import { Upload, Plus, Trash2, X, ImageIcon } from 'lucide-vue-next'

import { HINT_CLASS, ICON_BUTTON_CLASS, PANEL_BAR_CLASS, RED_BUTTON_CLASS, THUMB_CLASS } from '@/components/PropertyPanel'
import { cn } from '@/lib/utils'
import FileInput from '@/components/FileInput.vue'
import { getImageDataURL } from '@/utils/image'
import useHandleCreate from '@/hooks/useHandleCreate'
import useCanvas from '@/views/Canvas/useCanvas'
import { useTemplatesStore } from '@/store'

const { createImageElement } = useHandleCreate()
const [canvas] = useCanvas()
const templatesStore = useTemplatesStore()

const STORAGE_KEY = 'uploaded_images'
const MAX_STORED_IMAGES = 300
const searchTerm = ref('')
const uploadedImages = ref<string[]>([])

const normalizeImageUrl = (value: unknown) => {
  if (typeof value !== 'string') return null
  const trimmed = value.trim()
  return trimmed.length > 0 ? trimmed : null
}

const mergeImageList = (incoming: string[], prepend = false) => {
  if (!incoming.length) return

  const current = uploadedImages.value
  const combined = prepend ? [...incoming, ...current] : [...current, ...incoming]
  const deduped = Array.from(new Set(combined))

  uploadedImages.value = deduped.slice(0, MAX_STORED_IMAGES)
}

const extractImageUrlsFromObjects = (objects: any[]): string[] => {
  const urls: string[] = []

  const visit = (obj: any) => {
    if (!obj || typeof obj !== 'object') return

    const type = String(obj.type || '').toLowerCase()
    if (type === 'image' || type === 'gifimage') {
      const src = normalizeImageUrl(obj.imageEffectsOriginalSrc || obj.originSrc || obj.src)
      if (src) urls.push(src)
    }

    if (Array.isArray(obj.objects)) {
      obj.objects.forEach(visit)
    }
  }

  objects.forEach(visit)
  return urls
}

const syncImagesFromTemplates = () => {
  const urls = templatesStore.templates.flatMap(template =>
    extractImageUrlsFromObjects(template.objects as any[])
  )
  mergeImageList(urls)
}

const syncImageFromCanvasTarget = (target: any) => {
  if (!target) return

  const type = String(target.type || '').toLowerCase()
  if (type === 'image' || type === 'gifimage') {
    const src = normalizeImageUrl(
      target.imageEffectsOriginalSrc ||
      target.originSrc ||
      (typeof target.getSrc === 'function' ? target.getSrc() : target.src)
    )
    if (src) mergeImageList([src], true)
  }

  if (Array.isArray(target._objects)) {
    const groupedUrls = extractImageUrlsFromObjects(target._objects)
    mergeImageList(groupedUrls, true)
  }
}

const handleCanvasObjectAdded = (event: any) => {
  syncImageFromCanvasTarget(event?.target)
}

// Load uploaded images from localStorage on mount
onMounted(() => {
  const stored = localStorage.getItem(STORAGE_KEY)
  if (stored) {
    try {
      uploadedImages.value = JSON.parse(stored)
    } catch (e) {
      console.error('Failed to load uploaded images:', e)
      uploadedImages.value = []
    }
  }

  syncImagesFromTemplates()

  if (canvas) {
    canvas.on('object:added', handleCanvasObjectAdded)
  }
})

onBeforeUnmount(() => {
  if (canvas) {
    canvas.off('object:added', handleCanvasObjectAdded)
  }
})

watch(
  () => templatesStore.templates,
  () => {
    syncImagesFromTemplates()
  },
  { deep: true }
)

// Save to localStorage whenever uploadedImages changes
watch(uploadedImages, (newValue) => {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(newValue))
}, { deep: true })

const filteredUploadedImages = computed(() => {
  if (!searchTerm.value) return uploadedImages.value
  
  return uploadedImages.value.filter((_, index) => 
    `image ${index + 1}`.toLowerCase().includes(searchTerm.value.toLowerCase())
  )
})

const drawImage = (files: FileList) => {
  const imageFile = files[0]
  if (!imageFile) return
  
  getImageDataURL(imageFile).then((dataURL) => {
    // Add to canvas
    createImageElement(dataURL)

    mergeImageList([dataURL], true)
  })
}

const addImageToCanvas = (imageUrl: string) => {
  createImageElement(imageUrl)
}

const removeImage = (imageUrl: string) => {
  uploadedImages.value = uploadedImages.value.filter(image => image !== imageUrl)
}

const clearAllImages = () => {
  if (confirm('Are you sure you want to clear all uploaded images? This cannot be undone.')) {
    uploadedImages.value = []
  }
}
</script>
