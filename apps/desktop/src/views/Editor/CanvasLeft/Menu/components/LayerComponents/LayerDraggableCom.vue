<template>
  <!--
    One row of the layer list, like Figma's: a group's disclosure chevron, the
    type icon and the name, then (on hover) delete, lock and show / hide. Lock
    and show / hide stay in view while they are on. The selected layer sits on
    the soft accent tint; a hidden one is dimmed. Drag a row to reorder.
  -->
  <div
    class="group/layer flex h-7 min-w-0 items-center gap-0.5 rounded-[5px] pr-0.5 text-[11px] text-prop-value transition-colors select-none"
    :class="isSelected ? 'bg-prop-accent-soft' : 'hover:bg-prop-hover'"
    :style="{ paddingLeft: `${props.index * 16 + 2}px` }"
    @click.stop="selectElement(element.id)"
    @mousemove.stop="mouseoverElement(element.id)"
    @mouseleave.stop="mouseleaveElement(element.id)"
  >
    <button
      v-if="isGroup"
      type="button"
      class="flex h-6 w-4 shrink-0 items-center justify-center rounded-[3px] text-prop-icon hover:text-prop-value focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-inset focus-visible:ring-prop-border-strong"
      :aria-label="isExpanded ? 'Collapse group' : 'Expand group'"
      :aria-expanded="isExpanded"
      @click.stop="showElement(element.id)"
    >
      <ChevronRight class="h-3 w-3 stroke-[2] transition-transform" :class="isExpanded && 'rotate-90'" />
    </button>
    <span v-else class="w-4 shrink-0" aria-hidden="true" />

    <span class="flex h-6 w-5 shrink-0 items-center justify-center text-prop-icon" :title="typeLabel">
      <component :is="typeIcon" class="h-3.5 w-3.5 stroke-[1.5]" />
    </span>

    <span class="min-w-0 flex-1 truncate pl-1" :class="!element.visible && 'opacity-50'">{{ name }}</span>

    <div class="flex shrink-0 items-center">
      <button
        type="button"
        :class="ACTION_CLASS"
        title="Delete layer"
        aria-label="Delete layer"
        @click.stop="deleteElement(element.id)"
      >
        <Trash2 />
      </button>
      <button
        type="button"
        :class="ACTION_CLASS"
        :data-on="isLocked || undefined"
        :title="isLocked ? 'Unlock layer' : 'Lock layer'"
        :aria-label="isLocked ? 'Unlock layer' : 'Lock layer'"
        :aria-pressed="isLocked"
        @click.stop="lockElement(element.id, !isLocked)"
      >
        <Lock v-if="isLocked" />
        <LockOpen v-else />
      </button>
      <button
        type="button"
        :class="ACTION_CLASS"
        :data-on="!element.visible || undefined"
        :title="element.visible ? 'Hide layer' : 'Show layer'"
        :aria-label="element.visible ? 'Hide layer' : 'Show layer'"
        @click.stop="visibleElement(element.id)"
      >
        <Eye v-if="element.visible" />
        <EyeOff v-else />
      </button>
    </div>
  </div>
</template>

<script lang="ts" setup>
import { computed, type Component, type PropType } from 'vue'
import { storeToRefs } from 'pinia'
import type { Group, Object as FabricObject } from 'fabric'
import {
  Barcode, ChartColumnBig, ChevronRight, Circle, Crop, Eye, EyeOff, Film, Group as GroupIcon, Image, Lock, LockOpen,
  Minus, MoveRight, Pentagon, QrCode, Rainbow, Shapes, Sigma, Spline, Square, SquareDashed, Table, Trash2, Type, Video,
} from 'lucide-vue-next'
import { useMainStore } from '@/store'
import useHandleElement from '@/hooks/useHandleElement'

/**
 * A 24px action at the end of the row. Hidden until the row is hovered,
 * unless it is switched on (`data-on`: locked, hidden), which keeps it shown.
 */
const ACTION_CLASS = [
  'flex h-6 w-6 shrink-0 items-center justify-center rounded-[5px] text-prop-icon transition-colors',
  'hover:bg-prop-hover hover:text-prop-value',
  'focus-visible:opacity-100 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-inset focus-visible:ring-prop-border-strong',
  'opacity-0 group-hover/layer:opacity-100 data-[on]:opacity-100',
  '[&_svg]:h-3.5 [&_svg]:w-3.5 [&_svg]:stroke-[1.5]',
].join(' ')

/** Each element type's icon and default name */
const TYPES: Record<string, { label: string; icon: Component }> = {
  textbox: { label: 'Text', icon: Type },
  text: { label: 'Text', icon: Type },
  'i-text': { label: 'Text', icon: Type },
  itext: { label: 'Text', icon: Type },
  verticaltext: { label: 'Vertical text', icon: Type },
  arctext: { label: 'Arc text', icon: Rainbow },
  image: { label: 'Image', icon: Image },
  svgimage: { label: 'Image', icon: Image },
  cropimage: { label: 'Image', icon: Crop },
  gifimage: { label: 'GIF', icon: Film },
  video: { label: 'Video', icon: Video },
  mask: { label: 'Mask', icon: SquareDashed },
  path: { label: 'Path', icon: Spline },
  rect: { label: 'Rectangle', icon: Square },
  circle: { label: 'Circle', icon: Circle },
  ellipse: { label: 'Ellipse', icon: Circle },
  polygon: { label: 'Polygon', icon: Pentagon },
  line: { label: 'Line', icon: Minus },
  polyline: { label: 'Line', icon: Spline },
  arrow: { label: 'Arrow', icon: MoveRight },
  qrcode: { label: 'QR code', icon: QrCode },
  barcode: { label: 'Barcode', icon: Barcode },
  math: { label: 'Formula', icon: Sigma },
  table: { label: 'Table', icon: Table },
  chart: { label: 'Chart', icon: ChartColumnBig },
  group: { label: 'Group', icon: GroupIcon },
  activeselection: { label: 'Selection', icon: GroupIcon },
}

const TEXT_TYPES = ['textbox', 'text', 'i-text', 'itext', 'verticaltext', 'arctext']

const {
  selectElement,
  visibleElement,
  lockElement,
  deleteElement,
  showElement,
  mouseoverElement,
  mouseleaveElement,
} = useHandleElement()

const props = defineProps({
  element: {
    type: Object as PropType<FabricObject>,
    required: true,
  },
  index: {
    type: Number,
    required: true,
  }
})

const mainStore = useMainStore()
const { canvasObject } = storeToRefs(mainStore)

const type = computed(() => String(props.element.type ?? '').toLowerCase())
const isGroup = computed(() => type.value === 'group')
const isExpanded = computed(() => !!(props.element as Group & { isShow?: boolean }).isShow)
const isSelected = computed(() => !!canvasObject.value && (canvasObject.value as FabricObject).id === props.element.id)
const isLocked = computed(() => !!(props.element.lockMovementX && props.element.lockMovementY))

const typeLabel = computed(() => {
  const known = TYPES[type.value]?.label
  if (known) return known
  return type.value ? type.value.charAt(0).toUpperCase() + type.value.slice(1) : 'Layer'
})
const typeIcon = computed(() => TYPES[type.value]?.icon ?? Shapes)

/** A text layer shows its first line; others their layer name, or their type */
const name = computed(() => {
  const element = props.element as FabricObject & { text?: string; layer?: string }
  if (TEXT_TYPES.includes(type.value)) {
    const firstLine = String(element.text ?? '').trim().split('\n')[0]
    if (firstLine) return firstLine
  }
  return element.layer || typeLabel.value
})
</script>
