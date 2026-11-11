<template>
  <div class="shape-style-panel">
    <ElementPosition/>

    <!-- Shape points: edit the outline's anchors, straight or curved edges -->
    <PanelSection v-if="canEditPoints" title="Shape">
      <PropRow>
        <PropField label="Points">
          <button
            type="button"
            :class="TEXT_BUTTON_CLASS"
            class="flex-1"
            :data-active="editingPoints || undefined"
            @click="toggleEditPoints"
          >
            <component :is="editingPoints ? Check : PenTool" /><span>{{ editingPoints ? 'Done' : 'Edit points' }}</span>
          </button>
        </PropField>
        <PropField label="Edges">
          <PropSelect
            aria-label="Edges"
            :model-value="edges"
            :options="EDGE_OPTIONS"
            @update:model-value="(val) => changeEdges(val as ShapeEdges)"
          />
        </PropField>
        <template #trailing><span class="w-6" /></template>
      </PropRow>
    </PanelSection>

    <ElementOpacity />
    <ElementFill />
    <ElementStroke />
    <ElementShadow />
  </div>
</template>

<script lang="ts" setup>
import { computed, ref, watch } from 'vue'
import ElementPosition from '../Components/ElementPosition.vue'
import ElementOpacity from '../Components/ElementOpacity.vue'
import ElementShadow from '../Components/ElementShadow.vue'
import ElementStroke from '../Components/ElementStroke.vue'
import ElementFill from '../Backgrounds/ElementFill.vue'
import { PanelSection, PropRow, PropField, PropSelect, TEXT_BUTTON_CLASS } from '@/components/PropertyPanel'
import { Check, PenTool } from 'lucide-vue-next'
import { storeToRefs } from 'pinia'
import { useMainStore } from '@/store'
import type { Path } from '@/extension/object/Path'
import useCanvas from '@/views/Canvas/useCanvas'

type ShapeEdges = 'straight' | 'curved'

const EDGE_OPTIONS = [
  { label: 'Straight', value: 'straight' },
  { label: 'Curved', value: 'curved' },
]

const mainStore = useMainStore()
const { canvasObject } = storeToRefs(mainStore)
const handleElement = computed(() => canvasObject.value as any)

/** Only shapes built on our Path class have an editable outline (Rect / Ellipse objects do not). */
const shape = computed(() =>
  typeof handleElement.value?.enterPointEditing === 'function' ? handleElement.value as Path : null)
const canEditPoints = computed(() => !!shape.value)
const editingPoints = ref(false)
const edges = ref<ShapeEdges>('straight')

const syncFromShape = () => {
  editingPoints.value = !!shape.value?.isEditingPoints
  edges.value = shape.value?.hasCurvedEdges() ? 'curved' : 'straight'
}
watch(shape, syncFromShape, { immediate: true })

const toggleEditPoints = () => {
  if (!shape.value) return
  if (shape.value.isEditingPoints) shape.value.exitPointEditing()
  else shape.value.enterPointEditing()
  syncFromShape()
}

const changeEdges = (value: ShapeEdges) => {
  if (!shape.value) return
  const [ canvas ] = useCanvas()
  shape.value.setEdges(value)
  edges.value = value
  // Record the change for undo / autosave like any other canvas edit
  canvas.fire('object:modified', { target: shape.value } as any)
}
</script>

<style lang="scss" scoped>
.shape-style-panel {
  user-select: none;
}
</style>
