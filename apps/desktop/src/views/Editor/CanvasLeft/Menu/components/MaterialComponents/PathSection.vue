<template>
  <section class="space-y-1">
    <div v-for="category in categories" :key="category.type" class="space-y-0.5">
      <h4 class="flex h-6 items-center text-[11px] text-prop-label select-none">
        {{ category.type }}
      </h4>
      <div class="grid grid-cols-6 gap-0.5">
        <button
          v-for="(shape, index) in category.children"
          :key="index"
          type="button"
          :class="ICON_CELL_CLASS"
          @click="selectShape(shape)"
        >
          <svg
            overflow="visible"
            width="20"
            height="20"
            class="shrink-0"
          >
            <g :transform="`scale(${20 / shape.viewBox[0]}, ${20 / shape.viewBox[1]})`">
              <path
                vector-effect="non-scaling-stroke"
                stroke-linecap="round"
                stroke-linejoin="round"
                stroke-miterlimit="8"
                :fill="shape.outlined ? 'currentColor' : 'transparent'"
                :stroke="shape.outlined ? 'transparent' : 'currentColor'"
                stroke-width="1.5"
                :d="shape.path"
              />
            </g>
          </svg>
        </button>
      </div>
    </div>
  </section>
</template>

<script lang="ts" setup>
import { ICON_CELL_CLASS } from '@/components/PropertyPanel'
import type { PropType } from 'vue'
import { PathShapeLibs } from '@/configs/shape'
import type { PathPoolItem } from '@/types/elements'

const props = defineProps({
  categories: {
    type: Array as PropType<typeof PathShapeLibs>,
    default: () => PathShapeLibs,
  },
})

const emit = defineEmits<{
  (event: 'select', payload: PathPoolItem): void
}>()

const selectShape = (shape: PathPoolItem) => {
  emit('select', shape)
}
</script>
