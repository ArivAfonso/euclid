<template>
  <div class="shape-style-panel space-y-2.5 ">
    <ElementPosition/>

    <template v-if="canEditPoints">
      <Separator class="my-2" />

      <!-- Shape points: edit the outline's anchors, straight or curved edges -->
      <div class="space-y-2 border border-border/50 rounded-md p-2.5 bg-muted/20">
        <div class="flex items-center justify-between mb-1">
          <h3 class="text-xs font-bold text-foreground flex items-center gap-1.5 uppercase tracking-wide select-none">
            <div class="w-1.5 h-1.5 bg-red-600 rounded-sm"></div>
            Shape Points
          </h3>
        </div>

        <div class="grid grid-cols-2 gap-2">
          <div class="space-y-1">
            <Label class="text-[10px] text-muted-foreground flex items-center gap-1">
              <PenTool class="h-2.5 w-2.5" />
              Points</Label>
            <Button
              :variant="editingPoints ? 'default' : 'outline'"
              class="w-full h-7 px-2 text-[11px]"
              @click="toggleEditPoints"
            >
              <Check v-if="editingPoints" class="h-3 w-3 mr-1" />
              {{ editingPoints ? 'Done' : 'Edit points' }}
            </Button>
          </div>
          <div class="space-y-1">
            <Label class="text-[10px] text-muted-foreground flex items-center gap-1">
              <Spline class="h-2.5 w-2.5" />
              Edges</Label>
            <Select
              :model-value="edges"
              @update:model-value="(val) => changeEdges(val as ShapeEdges)"
            >
              <SelectTrigger class="h-7 text-[11px] border border-input hover:bg-accent">
                <SelectValue placeholder="Straight" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="straight" class="text-xs py-1">Straight</SelectItem>
                <SelectItem value="curved" class="text-xs py-1">Curved</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </div>
      </div>
    </template>

    <Separator class="my-2" />
    <ElementFill />

    <ElementBorder :hasStroke="hasStroke" />

    <Separator class="my-2" />
    <ElementShadow :hasShadow="hasShadow" />

    <Separator class="my-2" />
    <ElementOpacity />
  </div>
</template>

<script lang="ts" setup>
import { computed, ref, watch } from 'vue'
import ElementPosition from '../Components/ElementPosition.vue'
import ElementOpacity from '../Components/ElementOpacity.vue'
import ElementShadow from '../Components/ElementShadow.vue'
import ElementBorder from '../Components/ElementBorder.vue'
import ElementFill from '../Backgrounds/ElementFill.vue'
import { Separator } from '@/components/ui/separator'
import { Button } from '@/components/ui/button'
import { Label } from '@/components/ui/label'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Check, PenTool, Spline } from 'lucide-vue-next'
import { storeToRefs } from 'pinia'
import { useMainStore } from '@/store'
import type { Path } from '@/extension/object/Path'
import useCanvas from '@/views/Canvas/useCanvas'

type ShapeEdges = 'straight' | 'curved'

const mainStore = useMainStore()
const { canvasObject } = storeToRefs(mainStore)
const handleElement = computed(() => canvasObject.value as any)
const hasShadow = computed(() => handleElement.value?.shadow ? true : false)
const hasStroke = computed(() => handleElement.value?.stroke ? true : false)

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
  height: 100%;
  overflow-y: auto;
}
</style>
