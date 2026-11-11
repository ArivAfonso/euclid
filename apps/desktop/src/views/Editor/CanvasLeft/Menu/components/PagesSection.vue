<template>
  <div class="flex h-full flex-col">
    <!-- Title, where you are, and a new page -->
    <div :class="cn(PANEL_BAR_CLASS, 'gap-1.5')">
      <h3 class="text-[11px] font-semibold text-prop-title select-none">Pages</h3>
      <span class="text-[11px] tabular-nums text-prop-label select-none">{{ templateIndex + 1 }}/{{ templates.length }}</span>
      <span class="flex-1" />
      <button
        type="button"
        :class="ICON_BUTTON_CLASS"
        title="Add New Page"
        aria-label="Add New Page"
        @click="createTemplate"
      >
        <Plus />
      </button>
    </div>

    <!-- The pages: drag to reorder, Ctrl / Shift to pick several -->
    <div class="min-h-0 flex-1 overflow-y-auto px-4 py-3">
      <Draggable
        :modelValue="templates"
        :animation="200"
        :scroll="true"
        :scrollSensitivity="50"
        :setData="null"
        @end="handleDragEnd"
        itemKey="id"
        class="grid grid-cols-2 gap-x-2 gap-y-2.5"
      >
        <template #item="{ element, index }">
          <div
            class="min-w-0 cursor-pointer"
            @mousedown="($event: MouseEvent) => handleClickTemplateThumbnail($event, index)"
            v-contextmenu="contextmenusThumbnailItem"
          >
            <div
              :class="THUMB_CLASS"
              class="aspect-[4/3]"
              :data-active="templateIndex === index || undefined"
            >
              <!-- The thumbnail has its own pixel size: centered in the frame -->
              <div class="flex h-full w-full items-center justify-center p-1.5">
                <ThumbnailTemplate
                  class="overflow-hidden rounded-[3px]"
                  :template="element"
                  :size="100"
                  :visible="index < templatesLoadLimit"
                />
              </div>
              <!-- Also picked (Ctrl / Shift click) -->
              <span
                v-if="selectedTemplatesIndex.includes(index) && templateIndex !== index"
                class="absolute right-1.5 top-1.5 h-2 w-2 rounded-full bg-prop-value shadow-[0_0_0_1.5px_hsl(var(--prop-panel))]"
                aria-hidden="true"
              />
            </div>
            <div
              class="mt-1 px-0.5 text-[11px] tabular-nums select-none"
              :class="templateIndex === index ? 'font-medium text-prop-value' : 'text-prop-label'"
            >Page {{ index + 1 }}</div>
          </div>
        </template>
      </Draggable>
    </div>

    <!-- Page actions -->
    <div class="flex h-10 shrink-0 items-center gap-0.5 border-t border-prop-divider px-2">
      <button type="button" :class="FOOTER_BUTTON_CLASS" title="Select all pages (Ctrl+A)" @click="selectAllTemplate">
        <ListChecks />
        All
      </button>
      <button type="button" :class="FOOTER_BUTTON_CLASS" title="Duplicate page (Ctrl+D)" @click="copyAndPasteTemplate">
        <Copy />
        Duplicate
      </button>
      <button
        type="button"
        :class="FOOTER_BUTTON_CLASS"
        title="Delete page (Delete)"
        :disabled="templates.length <= 1"
        @click="() => deleteTemplate()"
      >
        <Trash2 />
        Delete
      </button>
      <button type="button" :class="FOOTER_BUTTON_CLASS" title="Present fullscreen (F5)" @click="startPresentation">
        <Play />
        Present
      </button>
    </div>

    <!-- Kept mounted for its upload dialog and reference-line popover -->
    <HomePopover />

    <!-- Presentation Mode Component -->
    <PresentationMode
      v-model="isPresentationActive"
      :start-index="templateIndex"
      @slide-change="handleSlideChange"
    />
  </div>
</template>

<script lang="ts" setup>
import { ref, computed } from 'vue'
import { storeToRefs } from 'pinia'
import { Plus, Copy, Trash2, ListChecks, Play } from 'lucide-vue-next'
import Draggable from 'vuedraggable'

import { ICON_BUTTON_CLASS, PANEL_BAR_CLASS, THUMB_CLASS } from '@/components/PropertyPanel'
import { cn } from '@/lib/utils'
import HomePopover from '@/components/HomePopover.vue'
import ThumbnailTemplate from '../../Thumb/components/Template.vue'
import PresentationMode from '@/components/PresentationMode.vue'

import { contextMenusThumbnails } from '@/configs/contextMenu'
import { useMainStore, useTemplatesStore, useKeyboardStore } from '@/store'
import { ContextMenu } from '@/components/Contextmenu/types'
import { fillDigit } from '@/utils/common/common'

import useLoadTemplates from '@/hooks/useLoadTemplates'
import useHandleTemplate from '@/hooks/useHandleTemplate'

/** A footer action: icon and label, quiet until hovered */
const FOOTER_BUTTON_CLASS = [
  'flex h-7 min-w-0 flex-1 items-center justify-center gap-1 rounded-[5px] text-[11px] text-prop-label transition-colors',
  'hover:bg-prop-hover hover:text-prop-value',
  'focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-inset focus-visible:ring-prop-border-strong',
  'disabled:pointer-events-none disabled:opacity-35',
  '[&_svg]:h-3.5 [&_svg]:w-3.5 [&_svg]:shrink-0 [&_svg]:stroke-[1.5]',
].join(' ')

const mainStore = useMainStore()
const templatesStore = useTemplatesStore()
const keyboardStore = useKeyboardStore()

const { templatesLoadLimit } = useLoadTemplates()
const { templates, templateIndex } = storeToRefs(templatesStore)
const { selectedTemplatesIndex: _selectedTemplatesIndex, thumbnailsFocus } = storeToRefs(mainStore)
const { ctrlKeyState, shiftKeyState } = storeToRefs(keyboardStore)
const { createTemplate, deleteTemplate, sortTemplates, cutTemplate, pasteTemplate, copyAndPasteTemplate, copyTemplate } = useHandleTemplate()

const selectedTemplatesIndex = computed(() => [..._selectedTemplatesIndex.value, templateIndex.value])
const isPresentationActive = ref(false)

// Select all templates
const selectAllTemplate = () => {
  const newSelectedTemplatesIndex = Array.from(Array(templates.value.length), (item, index) => index)
  mainStore.updateSelectedTemplatesIndex(newSelectedTemplatesIndex)
}

const contextmenusThumbnailItem = (): ContextMenu[] => {
  return [
    {
      text: 'Cut',
      subText: 'Ctrl + X',
      icon: 'Scissors',
      handler: cutTemplate,
    },
    {
      text: 'Copy',
      subText: 'Ctrl + C',
      icon: 'Copy',
      handler: copyTemplate,
    },
    {
      text: 'Paste',
      subText: 'Ctrl + V',
      icon: 'ClipboardPaste',
      handler: pasteTemplate,
    },
    {
      text: 'Select All',
      subText: 'Ctrl + A',
      icon: 'MousePointer2',
      handler: selectAllTemplate,
    },
    { divider: true },
    {
      text: 'New Page',
      subText: 'Enter',
      icon: 'FilePlus',
      handler: createTemplate,
    },
    {
      text: 'Duplicate Page',
      subText: 'Ctrl + D',
      icon: 'Copy',
      handler: copyAndPasteTemplate,
    },
    {
      text: 'Delete Page',
      subText: 'Delete',
      icon: 'Trash2',
      handler: () => deleteTemplate(),
    },
    { divider: true },
    {
      text: 'Preview from Current',
      subText: 'Shift + F5',
      icon: 'Play',
      handler: () => startPresentation(),
    },
  ]
}

// Set the focus state of the thumbnail toolbar
const setThumbnailsFocus = (focus: boolean) => {
  if (thumbnailsFocus.value === focus) return
  mainStore.setThumbnailsFocus(focus)

  if (!focus) mainStore.updateSelectedTemplatesIndex([])
}

// Sync data after drag-and-drop reordering
const handleDragEnd = (eventData: { newIndex: number; oldIndex: number }) => {
  const { newIndex, oldIndex } = eventData
  sortTemplates(newIndex, oldIndex)
}

// Click thumbnail
const handleClickTemplateThumbnail = (e: MouseEvent, index: number) => {
  const isMultiSelected = selectedTemplatesIndex.value.length > 1

  if (isMultiSelected && selectedTemplatesIndex.value.includes(index) && e.button !== 0) return

  // Hold Ctrl key
  if (ctrlKeyState.value) {
    if (templateIndex.value === index) {
      if (!isMultiSelected) return
    }
    else {
      if (selectedTemplatesIndex.value.includes(index)) {
        const newSelectedSlidesIndex = selectedTemplatesIndex.value.filter(item => item !== index)
      }
      else {
        const newSelectedSlidesIndex = [...selectedTemplatesIndex.value, index]
      }
    }
  }
  // Hold Shift key
  else if (shiftKeyState.value) {
    if (templateIndex.value === index && !isMultiSelected) return

    let minIndex = Math.min(...selectedTemplatesIndex.value)
    let maxIndex = index

    if (index < minIndex) {
      maxIndex = Math.max(...selectedTemplatesIndex.value)
      minIndex = index
    }

    const newSelectedSlidesIndex = []
    for (let i = minIndex; i <= maxIndex; i++) newSelectedSlidesIndex.push(i)
  }
  // Normal page switch
  else {
    mainStore.updateSelectedTemplatesIndex([])
    changeSlideIndex(index)
  }
}

// Switch page
const changeSlideIndex = (index: number) => {
  if (templateIndex.value === index) return
  templatesStore.setTemplateIndex(index)
  templatesStore.renderTemplate()
}

// Start presentation mode
const startPresentation = () => {
  templatesStore.syncCanvasToTemplate()
  isPresentationActive.value = true
}

// Handle slide change in presentation
const handleSlideChange = (index: number) => {
  if (index === templateIndex.value) return
  // Update the current template index in the store
  templatesStore.setTemplateIndex(index)
  // Keep the canvas on the page the index now points at
  templatesStore.renderTemplate()
}
</script>
