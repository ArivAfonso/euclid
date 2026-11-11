<template>
  <Dialog v-model:open="dialogVisible">
    <DialogContent class="sm:max-w-[600px] max-h-[90vh] overflow-y-auto">
      <DialogHeader>
        <DialogTitle>Export Your Design</DialogTitle>
        <DialogDescription>Choose an export format and configure your options below</DialogDescription>
      </DialogHeader>

      <div class="space-y-4">

        <!-- Format Selection Grid -->
        <div class="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <button
            v-for="tab in tabs"
            :key="tab.key"
            @click="selectedTab = tab.key"
            class="relative group"
          >
            <div 
              class="rounded-[8px] p-3 transition-colors"
              :class="[
                selectedTab === tab.key
                  ? 'bg-prop-active shadow-[0_0_0_2px_hsl(var(--prop-value))]'
                  : 'bg-prop-box hover:bg-prop-box-hover'
              ]"
            >
              <div class="text-[12px] font-semibold text-center">{{ tab.label.split(' ')[1] }}</div>
              <div class="text-[11px] text-prop-label text-center mt-1">{{ getFormatDescription(tab.key) }}</div>
              
              <!-- Active indicator -->
              <div 
                v-if="selectedTab === tab.key"
                class="absolute -top-2 -right-2 w-4 h-4 bg-primary rounded-full flex items-center justify-center"
              >
                <svg class="w-2.5 h-2.5 text-primary-foreground" fill="currentColor" viewBox="0 0 20 20">
                  <path fill-rule="evenodd" d="M16.707 5.293a1 1 0 010 1.414l-8 8a1 1 0 01-1.414 0l-4-4a1 1 0 011.414-1.414L8 12.586l7.293-7.293a1 1 0 011.414 0z" clip-rule="evenodd" />
                </svg>
              </div>
            </div>
          </button>
        </div>

        <!-- Content -->
        <div class="border-t border-prop-divider pt-4">
          <component :is="currentDialogComponent" @close="closeExport"></component>
        </div>
      </div>
    </DialogContent>
  </Dialog>
</template>

<script lang="ts" setup>
import { computed, ref, watch } from 'vue'
import { storeToRefs } from 'pinia'
import { useMainStore } from '@/store'
import { ExportTypes } from '@/types/common'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'

import ExportImage from './ExportImage.vue'
import ExportSVG from './ExportSVG.vue'
import ExportPDF from './ExportPDF.vue'
import ExportJSON from './ExportJSON.vue'
import ExportPPT from './ExportPPT.vue'

const mainStore = useMainStore()
const { exportType } = storeToRefs(mainStore)
const dialogVisible = ref(false)

const props = defineProps({
  visible: {
    type: Boolean,
    required: true,
  },
})

const emit = defineEmits<{
  (event: 'close'): void
}>()

watch(() => props.visible, (val) => {
  dialogVisible.value = val
})

interface TabItem {
  key: ExportTypes
  label: string
}

const tabs: TabItem[] = [
  { key: 'image', label: 'Export Image' },
  { key: 'svg', label: 'Export SVG' },
  { key: 'pdf', label: 'Export PDF' },
  { key: 'pptx', label: 'Export PPT' },
  { key: 'json', label: 'Export JSON' },
]

const formatDescriptions: Record<string, string> = {
  image: 'PNG/JPEG',
  svg: 'Vectors',
  pdf: 'Documents',
  pptx: 'PowerPoint',
  json: 'Data',
  '': '',
}

const getFormatDescription = (key: ExportTypes) => formatDescriptions[key] || ''

const dialogMap = {
  'image': ExportImage,
  'svg': ExportSVG,
  'pdf': ExportPDF,
  'pptx': ExportPPT,
  'json': ExportJSON,
} as const

const selectedTab = computed<ExportTypes>({
  get: () => (exportType.value || 'image') as ExportTypes,
  set: (val) => {
    mainStore.setExportType(val)
  },
})

const currentDialogComponent = computed(() => {
  if (!selectedTab.value) return null
  const component = dialogMap[selectedTab.value as keyof typeof dialogMap]
  return component || null
})

const closeExport = () => {
  emit('close')
}
</script>

<style lang="scss" scoped>
/* Grid-based design - styling primarily handled by Tailwind classes */
</style>