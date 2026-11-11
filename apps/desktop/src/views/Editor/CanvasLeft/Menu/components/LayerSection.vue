<template>
  <div class="flex h-full flex-col" @click.stop="cancelElement">
    <div :class="PANEL_BAR_CLASS">
      <PropSearch v-model="keywords" placeholder="Search layers" />
    </div>
    <div class="min-h-0 flex-1 overflow-y-auto px-2 py-2">
      <LayerDraggableSelf v-if="layerObjects.length" :elements="layerObjects" :index="0" />
      <p v-else class="px-2 py-6 text-center" :class="HINT_CLASS">
        {{ keywords.trim() ? 'No layers match your search.' : 'Nothing on this page yet.' }}
      </p>
    </div>
  </div>
</template>

<script lang="ts" setup>
import { computed, ref, unref, watch } from 'vue'
import { storeToRefs } from 'pinia'

import { HINT_CLASS, PANEL_BAR_CLASS, PropSearch } from '@/components/PropertyPanel'
import { useTemplatesStore } from '@/store'
import { ElementNames } from '@/types/elements'
import { WorkSpaceThumbType } from '@/configs/canvas'
import LayerDraggableSelf from './LayerComponents/LayerDraggableSelf.vue'
import useHandleElement from '@/hooks/useHandleElement'
import useCanvas from '@/views/Canvas/useCanvas'
import { FabricObject } from 'fabric'

const keywords = ref('')

const templatesStore = useTemplatesStore()
const { currentTemplate } = storeToRefs(templatesStore)
const { cancelElement } = useHandleElement()
const [ canvas ] = useCanvas()

// Track canvas object changes to force reactivity
const canvasVersion = ref(0)

// Listen to canvas events to trigger updates
if (canvas) {
  const updateLayers = () => {
    canvasVersion.value++
  }
  
  canvas.on('object:added', updateLayers)
  canvas.on('object:removed', updateLayers)
  canvas.on('object:modified', updateLayers)
}

const layerObjects = computed(() => {
  // Access canvasVersion to trigger reactivity
  canvasVersion.value
  
  if (!canvas) return []
  
  // Get objects directly from canvas
  const canvasObjects = canvas.getObjects() as FabricObject[]
  
  const normalized = unref(keywords).trim().toLowerCase()
  return canvasObjects.filter((item) => {
    const shouldShow = !WorkSpaceThumbType.includes(item.id)
      && item.type.toLowerCase() !== ElementNames.REFERENCELINE
    if (!shouldShow)
      return false
    if (!normalized)
      return true
    // The rows show a text layer's text, so it can be searched for too
    const text = (item as FabricObject & { text?: string }).text
    return item.type.toLowerCase().includes(normalized) ||
           (item.layer && item.layer.toLowerCase().includes(normalized)) ||
           (typeof text === 'string' && text.toLowerCase().includes(normalized))
  })
})
</script>
