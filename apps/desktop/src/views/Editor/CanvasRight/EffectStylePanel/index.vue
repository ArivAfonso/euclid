<template>
  <div class="effect-style-panel">
    <div class="flex h-10 items-center gap-1 border-b border-prop-divider px-2">
      <PropIconButton label="Back" @click="handleReturn"><ChevronLeft /></PropIconButton>
      <span class="text-[12px] font-medium text-prop-title">Special effects</span>
    </div>

    <!-- Fill & stroke layers -->
    <PanelSection title="Fill & stroke">
      <template #actions>
        <PropIconButton label="Add stroke layer" @click="addStroke"><Plus /></PropIconButton>
      </template>

      <div
        v-for="(item, index) in handleElement.effects?.filter(ele => ele.type === 0)"
        :key="item.id"
        class="space-y-0.5 border-t border-prop-divider pt-1 first:border-t-0 first:pt-0"
      >
        <div class="flex h-6 items-center justify-between">
          <span class="text-[12px] text-prop-label">Layer {{ index + 1 }}</span>
          <div class="-mr-1 flex items-center gap-px">
            <PropIconButton :label="item.visible === false ? 'Show' : 'Hide'" @click.stop="toggleVisible(item.id)">
              <EyeOff v-if="item.visible === false" />
              <Eye v-else />
            </PropIconButton>
            <PropIconButton label="Remove layer" @click.stop="subEffect(item.id)"><Minus /></PropIconButton>
          </div>
        </div>

        <PropRow label="Fill">
          <Checkbox v-model:checked="item.isFill" class="h-3.5 w-3.5 shrink-0" aria-label="Use fill" />
          <PropColor label="Fill color" :model-value="String(handleElement.fill || '#ffffff')" @update:model-value="(color: string) => updateFill(color)" />
        </PropRow>
        <PropRow label="Stroke">
          <Checkbox v-model:checked="item.isStroke" class="h-3.5 w-3.5 shrink-0" aria-label="Use stroke" />
          <PropColor label="Stroke color" :model-value="item.stroke || '#ffffff'" @update:model-value="(color: string) => updateStroke(color, item.id)" />
        </PropRow>
        <PropRow>
          <PropNumber
            :icon="AlignJustify"
            title="Stroke width"
            :min="0"
            :max="200"
            :model-value="item.strokeWidth"
            @update:model-value="(value) => (item.strokeWidth = value)"
            @commit="updateStrokeWidth"
          />
          <div class="flex shrink-0 items-center gap-0.5">
            <PropIconButton
              v-for="join in JOIN_STYLES"
              :key="join.value"
              :label="`${join.label} corner`"
              :active="item.strokeLineJoin === join.value"
              @click="item.strokeLineJoin = join.value as any; updateElement()"
            >
              <component :is="join.icon" />
            </PropIconButton>
          </div>
        </PropRow>
        <PropRow label="Offset">
          <Checkbox v-model:checked="item.isSkew" class="h-3.5 w-3.5 shrink-0" aria-label="Use offset" />
          <PropNumber prefix="X" title="Horizontal offset" :model-value="item.offsetX" @update:model-value="(value) => (item.offsetX = value)" @commit="updateElement" />
          <PropNumber prefix="Y" title="Vertical offset" :model-value="item.offsetY" @update:model-value="(value) => (item.offsetY = value)" @commit="updateElement" />
        </PropRow>
      </div>
    </PanelSection>

    <!-- Shadow layers -->
    <PanelSection title="Shadows">
      <template #actions>
        <PropIconButton label="Add shadow layer" @click="addShadow"><Plus /></PropIconButton>
      </template>

      <div
        v-for="(item, index) in handleElement.effects?.filter(ele => ele.type === 1)"
        :key="item.id"
        class="space-y-0.5 border-t border-prop-divider pt-1 first:border-t-0 first:pt-0"
      >
        <div class="flex h-6 items-center justify-between">
          <span class="text-[12px] text-prop-label">Shadow {{ index + 1 }}</span>
          <div class="-mr-1 flex items-center gap-px">
            <PropIconButton :label="item.visible === false ? 'Show' : 'Hide'" @click.stop="toggleVisible(item.id)">
              <EyeOff v-if="item.visible === false" />
              <Eye v-else />
            </PropIconButton>
            <PropIconButton label="Remove shadow" @click.stop="subEffect(item.id)"><Minus /></PropIconButton>
          </div>
        </div>
        <PropRow>
          <PropColor label="Shadow color" alpha :model-value="item.shadowColor || 'rgba(0,0,0,0.5)'" @update:model-value="(color: string) => updateShadowColor(color, item.id)" />
        </PropRow>
        <PropRow>
          <PropNumber prefix="X" title="Horizontal offset" :model-value="item.offsetX" @update:model-value="(value) => (item.offsetX = value)" @commit="updateElement" />
          <PropNumber prefix="Y" title="Vertical offset" :model-value="item.offsetY" @update:model-value="(value) => (item.offsetY = value)" @commit="updateElement" />
          <PropNumber :icon="Droplet" title="Blur" :min="0" :model-value="item.blur" @update:model-value="(value) => (item.blur = value)" @commit="updateElement" />
        </PropRow>
      </div>
    </PanelSection>
  </div>
</template>

<script lang="ts" setup>
import { Image, Rect, Textbox, IText, Object as FabricObject, Group } from "fabric";
import { storeToRefs } from "pinia";
import { ref, watch, onMounted, computed } from "vue";
import { mm2px, px2mm } from "@/utils/image";
import { ElementNames, RightStates, SupportEffects } from '@/types/elements'

import { useFabricStore, useMainStore, useTemplatesStore } from "@/store";

import useCanvas from "@/views/Canvas/useCanvas";
import Backgrounds from "../Backgrounds/index.vue";
import useHistorySnapshot from "@/hooks/useHistorySnapshot";
import useCanvasScale from '@/hooks/useCanvasScale'
import { EffectItem } from "@/types/common";
import { nanoid } from "nanoid";

import { Checkbox } from '@/components/ui/checkbox'
import {
  PanelSection, PropRow, PropNumber, PropColor, PropIconButton,
  JoinMiterIcon, JoinRoundIcon, JoinBevelIcon,
} from '@/components/PropertyPanel'
import { AlignJustify, ChevronLeft, Droplet, Eye, EyeOff, Minus, Plus } from 'lucide-vue-next'

const JOIN_STYLES = [
  { label: 'Miter', value: 'miter', icon: JoinMiterIcon },
  { label: 'Round', value: 'round', icon: JoinRoundIcon },
  { label: 'Bevel', value: 'bevel', icon: JoinBevelIcon },
] as const

const mainStore = useMainStore();
const templatesStore = useTemplatesStore();
const fabricStore = useFabricStore();
const { addHistorySnapshot } = useHistorySnapshot();
const { canvasObject, rightState } = storeToRefs(mainStore);
const { currentTemplate } = storeToRefs(templatesStore);
const { clip, safe, zoom, opacity } = storeToRefs(fabricStore);
const { setCanvasSize, resetCanvas } = useCanvasScale();
const handleElement = computed(() => canvasObject.value as Image | IText | Group);

const handleReturn = () => {
  rightState.value = RightStates.ELEMENT_STYLE
}

const addStroke = () => {
  const strokeItem = {
    type: 0,
    id: nanoid(8),
    isFill: false,
    isStroke: false,
    isSkew: false,
    stroke: '#fff',
    strokeWidth: 1,
    strokeLineJoin: 'round' as CanvasLineJoin,
    offsetX: 0,
    offsetY: 0,
    blur: 0,
    shadowColor: 'rgba(0, 0, 0, 0.5)'
  }
  if (!handleElement.value.effects) {
    handleElement.value.effects = [strokeItem]
  }
  else {
    handleElement.value.effects?.push(strokeItem)
  }
  updateElement()
}

const subEffect = (key: string) => {
  handleElement.value.effects = handleElement.value.effects?.filter(item => item.id !== key)
  updateElement()
}

const addShadow = () => {
  const shadowItem = {
    type: 1,
    id: nanoid(8),
    isFill: false,
    isStroke: false,
    isSkew: false,
    stroke: '#fff',
    strokeWidth: 1,
    strokeLineJoin: 'round' as CanvasLineJoin,
    offsetX: 4,
    offsetY: 4,
    blur: 4,
    shadowColor: 'rgba(0, 0, 0, 0.5)'
  }
  if (!handleElement.value.effects) {
    handleElement.value.effects = [shadowItem]
  }
  else {
    handleElement.value.effects?.push(shadowItem)
  }
  updateElement()
}

const toggleVisible = (key: string) => {
  const item = handleElement.value.effects?.find(ele => ele.id === key)
  if (!item) return
  item.visible = item.visible === false ? true : false
  updateElement()
}

const updateFill = (color: string) => {
  handleElement.value.fill = color
}

const updateStroke = (color: string, key: string) => {
  handleElement.value.effects?.filter(item => item.id === key).map(ele => ele.stroke = color)
  updateElement()
}

const updateShadowColor = (color: string, key: string) => {
  handleElement.value.effects?.filter(item => item.id === key).map(ele => ele.shadowColor = color)
  updateElement()
}

const updateStrokeWidth = () => {
  updateElement()
}

const updateElement = () => {
  if (!handleElement.value || !handleElement.value.effects) return
  const elementType = handleElement.value.type.toLowerCase()
  if (!SupportEffects.includes(elementType)) return
  if (elementType === ElementNames.GROUP || elementType === ElementNames.ACTIVE) {
    const groupObject = handleElement.value as Group
    groupObject._objects.forEach(item => {
      if (SupportEffects.includes(item.type.toLowerCase())) {
        const element = item as IText
        element.set({effects: handleElement.value.effects})
        element.renderEffects()
      }
    })
  } 
  else {
    (handleElement.value as IText | Image).renderEffects()
  }
}

</script>

<style lang="scss" scoped>
.effect-style-panel {
  user-select: none;
}
</style>
