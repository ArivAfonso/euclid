<template>
  <div class="flex h-full flex-col">
    <div :class="PANEL_BAR_CLASS">
      <PropSearch v-model="searchTerm" placeholder="Search templates" />
    </div>

    <div ref="templateRef" class="min-h-0 flex-1 overflow-y-auto">
      <p v-if="isLoading" class="px-4 py-6 text-center" :class="HINT_CLASS">Loading templates…</p>
      <p v-else-if="!filteredTemplates.length" class="px-4 py-6 text-center" :class="HINT_CLASS">No templates match your search.</p>

      <!-- One section per format: Landscape (16:9), Square (1:1), Classic (1080 × 1440), Portrait -->
      <PanelSection v-for="group in templateGroups" :key="group.key" :title="group.title" collapsible>
        <template #title>
          {{ group.title }}<span class="ml-1.5 font-normal tabular-nums text-prop-label" aria-hidden="true">{{ group.items.length }}</span>
        </template>
        <div class="grid gap-2" :class="group.columns === 1 ? 'grid-cols-1' : 'grid-cols-2'">
          <button
            v-for="item in group.items"
            :key="item.id"
            type="button"
            :class="THUMB_CLASS"
            :style="{ aspectRatio: `${item.width} / ${item.height}` }"
            :title="item.title"
            @click="requestTemplateChange(item)"
          >
            <img
              :src="item.preview"
              :alt="item.title"
              class="h-full w-full object-contain"
              loading="lazy"
              @error="(event) => handleImageError(event)">
          </button>
        </div>
      </PanelSection>
    </div>

    <Dialog v-model:open="confirmOpen">
      <DialogContent class="max-w-md">
        <DialogHeader>
          <DialogTitle>
            Switch Template
          </DialogTitle>
          <DialogDescription>
            Applying a new template will replace the current design. You can undo this with Ctrl+Z.
          </DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <DialogClose as-child>
            <Button variant="outline" class="h-7 text-[11px] border-prop-border">Cancel</Button>
          </DialogClose>
          <Button :disabled="isApplying" @click="applyTemplate" class="h-7 text-[11px]">
            <Loader2 v-if="isApplying" class="mr-2 size-3.5 animate-spin" />
            <span>{{ isApplying ? 'Applying…' : 'Confirm' }}</span>
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  </div>
</template>

<script lang="ts" setup>
import { computed, onMounted, ref } from 'vue'
import { Loader2 } from 'lucide-vue-next'
import { useRouter } from 'vue-router'

import { Button } from '@/components/ui/button'
import { HINT_CLASS, PANEL_BAR_CLASS, PanelSection, PropSearch, THUMB_CLASS } from '@/components/PropertyPanel'
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { toast } from '@/components/ui/toast'
import { useTemplatesStore } from '@/store'

interface LocalTemplateItem {
  id: string
  title: string
  preview: string
  jsonPath: string
  width: number
  height: number
}

// List of available local templates with their dimensions
// NOTE: previewExt defaults to 'jpeg' — set to 'png' for templates whose preview is a .png file
const LOCAL_TEMPLATES: { name: string; width: number; height: number; previewExt?: string }[] = [
  { name: 'architecture', width: 940, height: 788 },
  { name: 'bbq', width: 1600, height: 900 },
  { name: 'book-3', width: 1600, height: 2560, previewExt: 'png' },
  { name: 'buritto', width: 1080, height: 1080 },
  { name: 'business-book-2', width: 1600, height: 2560 },
  { name: 'business-book', width: 1600, height: 2560 },
  { name: 'car-insurance', width: 1080, height: 1080 },
  { name: 'clock', width: 1080, height: 1440 },
  { name: 'cocktail', width: 1080, height: 1440 },
  { name: 'energy-drink', width: 1080, height: 1080 },
  { name: 'ferrari', width: 1600, height: 900 },
  { name: 'fried-chicken', width: 1080, height: 1080, previewExt: 'png' },
  { name: 'furniture-2', width: 1080, height: 1080 },
  { name: 'furniture', width: 1080, height: 1080 },
  { name: 'handbag', width: 940, height: 788 },
  { name: 'headphones', width: 1080, height: 1080 },
  { name: 'ikea', width: 1080, height: 1440 },
  { name: 'insurance', width: 1080, height: 1080 },
  { name: 'jordans', width: 1080, height: 1080, previewExt: 'png' },
  { name: 'lincoln', width: 1600, height: 2560 },
  { name: 'market', width: 1080, height: 1440 },
  { name: 'mongol-empire', width: 1600, height: 2560 },
  { name: 'nike-shoes-1', width: 1080, height: 1080 },
  { name: 'nike', width: 2000, height: 2000 },
  { name: 'peace-book', width: 1600, height: 2560 },
  { name: 'pizza', width: 1080, height: 1080 },
  { name: 'sale', width: 1080, height: 1080 },
  { name: 'save-the-date', width: 940, height: 788 },
  { name: 'shapes-book', width: 1600, height: 2560 },
  { name: 'smoothie', width: 940, height: 788 },
  { name: 'starbucks', width: 940, height: 788 },
  { name: 'startup-summit', width: 1080, height: 1080 },
  { name: 'toys', width: 1080, height: 1080 },
  { name: 'turntable', width: 940, height: 788, previewExt: 'png' },
  { name: 'water-can', width: 1080, height: 1080, previewExt: 'png' },
  { name: 'wedding', width: 1600, height: 900 },
  { name: 'wedding-2', width: 1080, height: 1440 },
  { name: 'yoga-book', width: 1600, height: 2560 },
  { name: 'yoga', width: 940, height: 788 },
]

const formatTitle = (name: string): string => {
  return name
    .split('-')
    .map(word => word.charAt(0).toUpperCase() + word.slice(1))
    .join(' ')
}

const router = useRouter()
const templatesStore = useTemplatesStore()

const templateItems = ref<LocalTemplateItem[]>([])
const searchTerm = ref('')
const isLoading = ref(false)
const isApplying = ref(false)
const confirmOpen = ref(false)
const selectedTemplate = ref<LocalTemplateItem | null>(null)
const templateRef = ref<HTMLElement | null>(null)

const filteredTemplates = computed(() => {
  const term = searchTerm.value.trim().toLowerCase()
  if (!term)
    return templateItems.value
  return templateItems.value.filter((item) =>
    item.title.toLowerCase().includes(term),
  )
})

// Landscape templates (width > height)
const landscapeTemplates = computed(() => {
  return filteredTemplates.value.filter((item) => item.width > item.height)
})

// Square templates (width === height)
const squareTemplates = computed(() => {
  return filteredTemplates.value.filter((item) => item.width === item.height)
})

// Dedicated Classic section (1080 × 1440) (the newest 3:4 templates)
const is1080x1440 = (item: LocalTemplateItem) => item.width === 1080 && item.height === 1440

const portrait1080Templates = computed(() => {
  return filteredTemplates.value.filter(is1080x1440)
})

// Portrait templates (height > width), excluding those with their own section
const portraitTemplates = computed(() => {
  return filteredTemplates.value.filter((item) => item.height > item.width && !is1080x1440(item))
})

/** The sections that have templates (after the search), in their order */
const templateGroups = computed(() => [
  { key: 'landscape', title: 'Landscape', columns: 1, items: landscapeTemplates.value },
  { key: 'square', title: 'Square', columns: 2, items: squareTemplates.value },
  { key: 'classic', title: 'Classic', columns: 2, items: portrait1080Templates.value },
  { key: 'portrait', title: 'Portrait', columns: 2, items: portraitTemplates.value },
].filter((group) => group.items.length > 0))

const handleImageError = (event: Event) => {
  const target = event.target as HTMLImageElement
  target.src = new URL('/src/assets/images/loading.gif', import.meta.url).href
}

const loadLocalTemplates = () => {
  isLoading.value = true
  try {
    templateItems.value = LOCAL_TEMPLATES.map((template) => ({
      id: template.name,
      title: formatTitle(template.name),
      // Use relative paths — in the built Electron app loaded via file://,
      // absolute /euclid-templates/ would resolve to C:/euclid-templates/ (wrong).
      // Relative ./euclid-templates/ resolves correctly against dist/index.html.
      preview: `./euclid-templates/${template.name}.${template.previewExt ?? 'jpeg'}`,
      jsonPath: `./euclid-templates/${template.name}.json`,
      width: template.width,
      height: template.height,
    }))
  }
  catch (error) {
    const description = error instanceof Error ? error.message : 'Unknown error'
    toast({
      variant: 'destructive',
      title: 'Failed to load templates',
      description,
    })
  }
  finally {
    isLoading.value = false
  }
}

const requestTemplateChange = (item: LocalTemplateItem) => {
  selectedTemplate.value = item
  confirmOpen.value = true
}

const applyTemplate = async () => {
  if (!selectedTemplate.value)
    return
  isApplying.value = true
  try {
    const response = await fetch(selectedTemplate.value.jsonPath)
    if (!response.ok) {
      throw new Error(`Failed to fetch template: ${response.statusText}`)
    }
    const data = await response.json()
    router.push({
      path: router.currentRoute.value.path,
      query: {
        ...router.currentRoute.value.query,
        template: String(selectedTemplate.value.id),
      },
    })
    await templatesStore.changeTemplate(data)
    toast({ title: 'Template switched successfully' })
    confirmOpen.value = false
  }
  catch (error) {
    const description = error instanceof Error ? error.message : 'Unknown error'
    toast({
      variant: 'destructive',
      title: 'Template loading failed',
      description,
    })
  }
  finally {
    isApplying.value = false
  }
}

onMounted(() => {
  loadLocalTemplates()
})
</script>
