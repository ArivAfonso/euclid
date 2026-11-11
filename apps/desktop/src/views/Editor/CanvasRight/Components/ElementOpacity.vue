<template>
  <!--
    Appearance, like Figma's: opacity and (when the element has corners)
    corner radius side by side, with a toggle to set each corner on its own.
    The header holds the export visibility (eye) and the blend mode (drop).
  -->
  <PanelSection v-if="canvasObject" title="Appearance">
    <template #actions>
      <PropIconButton
        :label="showInExport ? 'Shown in export (click to hide)' : 'Hidden from export (click to show)'"
        :active="!showInExport"
        @click="toggleShowInExport"
      >
        <Eye v-if="showInExport" />
        <EyeOff v-else />
      </PropIconButton>
      <DropdownMenu>
        <DropdownMenuTrigger as-child>
          <button
            type="button"
            :class="ICON_BUTTON_CLASS"
            :data-active="blendMode !== 'source-over' || undefined"
            :title="`Blend mode: ${blendLabel}`"
            aria-label="Blend mode"
          >
            <Droplet />
          </button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" class="max-h-[360px] w-40 overflow-y-auto">
          <DropdownMenuRadioGroup :model-value="blendMode" @update:model-value="(value) => changeBlendMode(String(value))">
            <DropdownMenuRadioItem v-for="option in blendOptions" :key="option.value" :value="option.value" class="text-xs text-prop-select">
              {{ option.label }}
            </DropdownMenuRadioItem>
          </DropdownMenuRadioGroup>
        </DropdownMenuContent>
      </DropdownMenu>
    </template>

    <PropRow>
      <PropField label="Opacity">
        <PropNumber
          :icon="OpacityIcon"
          title="Opacity"
          suffix="%"
          :min="0"
          :max="100"
          :precision="0"
          :model-value="Math.round(opacity * 100)"
          @update:model-value="(value) => updateOpacity(value / 100)"
        />
      </PropField>
      <PropField v-if="corners" label="Corner radius">
        <PropNumber
          :icon="CornerRadiusIcon"
          title="Corner radius"
          :min="0"
          :max="maxCornerRadius || 200"
          :disabled="maxCornerRadius === 0"
          :placeholder="corners.individual ? 'Mixed' : undefined"
          :model-value="corners.individual ? null : corners.uniform"
          @update:model-value="setUniformCorners"
        />
      </PropField>
      <span v-else class="flex-1" />
      <template #trailing>
        <PropIconButton
          v-if="corners"
          :label="corners.individual ? 'Same radius for all corners' : 'Set each corner separately'"
          :active="corners.individual"
          :disabled="maxCornerRadius === 0"
          @click="corners.individual ? setUniformMode() : setIndividualMode()"
        >
          <IndependentCornersIcon />
        </PropIconButton>
        <span v-else class="w-6" />
      </template>
    </PropRow>

    <!-- Each corner on its own: top left, top right / bottom left, bottom right -->
    <PropRow v-if="corners?.individual">
      <div class="grid min-w-0 flex-1 grid-cols-2 gap-2">
        <PropNumber
          v-for="corner in CORNERS"
          :key="corner.key"
          :icon="corner.icon"
          :title="corner.label"
          :min="0"
          :max="maxCornerRadius || 200"
          :model-value="corners.corners[corner.key]"
          @update:model-value="(value) => setCorner(corner.key, value)"
        />
      </div>
      <template #trailing><span class="w-6" /></template>
    </PropRow>

    <slot />
  </PanelSection>
</template>

<script lang="ts" setup>
import { computed, defineComponent, h, ref, watch } from 'vue'
import { storeToRefs } from 'pinia'
import { Droplet, Eye, EyeOff } from 'lucide-vue-next'
import { useMainStore, useTemplatesStore } from '@/store'
import { BlendModes } from '@/configs/images'
import useCanvas from '@/views/Canvas/useCanvas'
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuRadioGroup, DropdownMenuRadioItem, DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import {
  PanelSection, PropRow, PropField, PropNumber, PropIconButton,
  OpacityIcon, CornerRadiusIcon, IndependentCornersIcon, ICON_BUTTON_CLASS,
} from '@/components/PropertyPanel'

export interface CornerValues {
  tl: number
  tr: number
  bl: number
  br: number
}
export interface CornerState {
  uniform: number
  corners: CornerValues
  individual: boolean
}

const props = defineProps<{
  /** Corner radius state, for elements with corners (images ...) */
  corners?: CornerState
  maxCornerRadius?: number
}>()

const emit = defineEmits<{ 'update:corners': [value: CornerState] }>()

/** One rounded corner, turned to point at its corner of the box */
const cornerIcon = (rotate: number) => defineComponent({
  setup: (_, { attrs }) => () => h('svg', {
    viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', 'stroke-width': 2, 'stroke-linecap': 'round', ...attrs,
    style: { transform: `rotate(${rotate}deg)` },
  }, [h('path', { d: 'M6 18v-6a6 6 0 0 1 6-6h6' })]),
})

const CORNERS: { key: keyof CornerValues; label: string; icon: ReturnType<typeof cornerIcon> }[] = [
  { key: 'tl', label: 'Top left radius', icon: cornerIcon(0) },
  { key: 'tr', label: 'Top right radius', icon: cornerIcon(90) },
  { key: 'bl', label: 'Bottom left radius', icon: cornerIcon(270) },
  { key: 'br', label: 'Bottom right radius', icon: cornerIcon(180) },
]

const { canvasObject } = storeToRefs(useMainStore())
const templatesStore = useTemplatesStore()

const blendOptions = BlendModes.map((item) => ({ label: item.name, value: item.key }))

const opacity = ref<number>(canvasObject.value?.opacity ?? 1)
const blendMode = ref<string>((canvasObject.value?.globalCompositeOperation as string) || 'source-over')
const blendLabel = computed(() => blendOptions.find((option) => option.value === blendMode.value)?.label ?? 'Normal')

// The panel stays alive between selections: follow the selected element
watch(canvasObject, (element) => {
  opacity.value = element?.opacity ?? 1
  blendMode.value = (element?.globalCompositeOperation as string) || 'source-over'
})

const updateOpacity = (value: number) => {
  const [canvas] = useCanvas()
  if (!canvasObject.value) return
  opacity.value = Math.min(1, Math.max(0, value))
  canvasObject.value.opacity = opacity.value
  canvas.renderAll()
}

const changeBlendMode = (globalCompositeOperation: string) => {
  const [canvas] = useCanvas()
  if (!canvasObject.value) return
  blendMode.value = globalCompositeOperation
  canvasObject.value.set({ globalCompositeOperation })
  canvas.renderAll()
}

// ─── Export visibility ───

const showInExport = computed(() => (canvasObject.value as any)?.showInExport !== false)

const toggleShowInExport = () => {
  const [canvas] = useCanvas()
  if (!canvasObject.value) return
  templatesStore.modifedElement(canvasObject.value, { showInExport: !showInExport.value })
  canvas.renderAll()
}

// ─── Corners ───

const cap = (value: number) => Math.max(0, Math.min(Math.round(value), props.maxCornerRadius || 200))

const emitCorners = (patch: Partial<CornerState>) => {
  if (!props.corners) return
  emit('update:corners', { ...props.corners, corners: { ...props.corners.corners }, ...patch })
}

const setUniformCorners = (value: number) => {
  const uniform = cap(value)
  emitCorners({ uniform, individual: false, corners: { tl: uniform, tr: uniform, bl: uniform, br: uniform } })
}

const setUniformMode = () => emitCorners({ individual: false })

// Switching to separate corners starts every corner at the shared radius
const setIndividualMode = () => {
  if (!props.corners) return
  const value = props.corners.uniform
  emitCorners({ individual: true, corners: { tl: value, tr: value, bl: value, br: value } })
}

const setCorner = (key: keyof CornerValues, value: number) => {
  if (!props.corners) return
  emitCorners({ corners: { ...props.corners.corners, [key]: cap(value) } })
}
</script>
