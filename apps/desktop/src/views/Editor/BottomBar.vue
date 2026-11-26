<template>
  <div data-onboarding="bottom-bar" class="glass h-[18px] flex items-center justify-between px-2.5 border-t text-muted-foreground text-[11px] leading-none select-none">
    <div class="flex items-center gap-3 whitespace-nowrap">
      <span>{{ objectCount }} {{ objectCount === 1 ? 'object' : 'objects' }}</span>
      <span>X: {{ mouseX }}  Y: {{ mouseY }}</span>
      <span v-if="selectedObject">
        {{ selectedObject.type }}
        {{ Math.round(selectedObject.width * selectedObject.scaleX) }}×{{ Math.round(selectedObject.height * selectedObject.scaleY) }}
      </span>
    </div>
    <div class="flex items-center gap-3 whitespace-nowrap">
      <!-- First of the right group, so the other items stay put as its text changes -->
      <div role="status" aria-live="polite" class="flex h-full items-center">
        <component
          :is="indicator.actionable ? 'button' : 'span'"
          v-if="indicator.status !== 'none'"
          :type="indicator.actionable ? 'button' : undefined"
          :title="indicator.title"
          :data-save-status="indicator.status"
          :class="[
            'flex h-full items-center gap-1 rounded-sm',
            indicator.actionable && '-mx-1.5 px-1.5 hover:bg-prop-hover hover:text-prop-value',
            indicator.status === 'failed' && 'text-red-600 dark:text-red-400',
          ]"
          @click="indicator.actionable && saveNow()"
        >
          <LoaderCircle v-if="indicator.status === 'saving'" class="size-[11px] animate-spin stroke-[2] motion-reduce:animate-none" />
          <TriangleAlert v-else-if="indicator.status === 'failed'" class="size-[11px] stroke-[2]" />
          <span v-else-if="indicator.status === 'pending'" class="inline-block size-1.5 rounded-full bg-amber-500" />
          <Check v-else class="size-[11px] stroke-[2] text-green-500" />
          {{ indicator.label }}
        </component>
      </div>
      <span>{{ unitLabel }}</span>
      <span>Zoom: {{ zoomPercent }}</span>
      <span>{{ canvasWidth }}×{{ canvasHeight }} {{ unitLabel }}</span>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { storeToRefs } from 'pinia'
import { useFabricStore, useMainStore, useTemplatesStore } from '@/store'
import { WorkSpaceDrawType } from '@/configs/canvas'
import { DesignUnitMode } from '@/configs/background'
import { px2inch, px2mm } from '@/utils/image'
import { Check, LoaderCircle, TriangleAlert } from 'lucide-vue-next'
import { useSaveIndicator } from '@/hooks/useSaveIndicator'

const fabricStore = useFabricStore()
const mainStore = useMainStore()
const templatesStore = useTemplatesStore()
const { mouseX, mouseY, zoom } = storeToRefs(fabricStore)
const { canvasObject, unitMode } = storeToRefs(mainStore)
const { currentTemplate } = storeToRefs(templatesStore)

// Saving: the history store writes edits as they're made (see store/modules/snapshot)
const { indicator, saveNow } = useSaveIndicator()

const selectedObject = computed(() => {
  const obj = canvasObject.value
  if (!obj) return null
  return { type: obj.type, width: obj.width || 0, height: obj.height || 0, scaleX: obj.scaleX || 1, scaleY: obj.scaleY || 1 }
})

const unitLabel = computed(() => DesignUnitMode.find(u => u.id === unitMode.value)?.name ?? 'px')

const zoomPercent = computed(() => `${Math.round(zoom.value * 100)}%`)

const formatDim = (val: number) => {
  if (unitMode.value === 0) return px2mm(val).toFixed(1)
  if (unitMode.value === 2) return px2inch(val).toFixed(1)
  return Math.round(val)
}

const canvasWidth = computed(() => {
  const t = currentTemplate.value
  return t ? formatDim(t.width) : '—'
})

const canvasHeight = computed(() => {
  const t = currentTemplate.value
  return t ? formatDim(t.height) : '—'
})

const objectCount = computed(() => {
  const t = currentTemplate.value
  if (!t || !Array.isArray(t.objects)) return 0
  return t.objects.filter((obj: any) => obj.id !== WorkSpaceDrawType).length
})
</script>
