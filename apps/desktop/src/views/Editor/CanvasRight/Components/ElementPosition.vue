<template>
  <!-- Position and Layout, like the top of Figma's inspector -->
  <!-- Two-column rows share one grid, so their middle gap lines up down the panel -->
  <PanelSection title="Position">
    <PropRow label="Alignment">
      <div class="grid min-w-0 flex-1 grid-cols-2 gap-2">
        <div :class="ICON_GROUP_CLASS">
          <PropIconButton label="Align left" @click="alignElement(AlignCommand.LEFT)"><AlignStartVertical /></PropIconButton>
          <PropIconButton label="Align horizontal centers" @click="alignElement(AlignCommand.VERTICAL)"><AlignCenterVertical /></PropIconButton>
          <PropIconButton label="Align right" @click="alignElement(AlignCommand.RIGHT)"><AlignEndVertical /></PropIconButton>
        </div>
        <div :class="ICON_GROUP_CLASS">
          <PropIconButton label="Align top" @click="alignElement(AlignCommand.TOP)"><AlignStartHorizontal /></PropIconButton>
          <PropIconButton label="Align vertical centers" @click="alignElement(AlignCommand.HORIZONTAL)"><AlignCenterHorizontal /></PropIconButton>
          <PropIconButton label="Align bottom" @click="alignElement(AlignCommand.BOTTOM)"><AlignEndHorizontal /></PropIconButton>
        </div>
      </div>
      <template #trailing><span class="w-6" /></template>
    </PropRow>

    <PropRow label="Position">
      <div class="grid min-w-0 flex-1 grid-cols-2 gap-2">
        <PropNumber
          prefix="X"
          title="X position"
          :model-value="left.modelValue as number"
          @update:model-value="(value) => previewValue('left', value)"
          @commit="(value) => left.onChange(value)"
        />
        <PropNumber
          prefix="Y"
          title="Y position"
          :model-value="top.modelValue as number"
          @update:model-value="(value) => previewValue('top', value)"
          @commit="(value) => top.onChange(value)"
        />
      </div>
      <template #trailing><span class="w-6" /></template>
    </PropRow>

    <!-- Rotation and flip share one labelled block: "Orientation" over the angle + turn buttons, then the flips -->
    <PropRow label="Orientation" :icon="RotateCw">
      <div class="grid min-w-0 flex-1 grid-cols-2 gap-2">
        <PropNumber
          :icon="AngleIcon"
          title="Rotation"
          suffix="°"
          :min="-360"
          :max="360"
          :precision="1"
          :model-value="angleValue"
          @update:model-value="(value) => setAngle(value, false)"
          @commit="(value) => setAngle(value, true)"
        />
        <div :class="ICON_GROUP_CLASS">
          <PropIconButton label="Rotate 45° left" @click="changeRotate45('-')"><RotateCcw /></PropIconButton>
          <PropIconButton label="Rotate 45° right" @click="changeRotate45('+')"><RotateCw /></PropIconButton>
        </div>
      </div>
      <template #trailing><span class="w-6" /></template>
    </PropRow>

    <!-- Unlabelled (it belongs to Orientation): each flip a half-width toggle with its name (not text: it can't be flipped) -->
    <PropRow v-if="!isTextElement">
      <div class="grid min-w-0 flex-1 grid-cols-2 gap-2">
        <div :class="ICON_GROUP_CLASS">
          <PropIconButton label="Flip horizontal" :active="handleFlip.includes('flipX')" @click="toggleFlip('flipX')">
            <FlipHorizontal2 /><span>Horizontal</span>
          </PropIconButton>
        </div>
        <div :class="ICON_GROUP_CLASS">
          <PropIconButton label="Flip vertical" :active="handleFlip.includes('flipY')" @click="toggleFlip('flipY')">
            <FlipVertical2 /><span>Vertical</span>
          </PropIconButton>
        </div>
      </div>
      <template #trailing><span class="w-6" /></template>
    </PropRow>

    <!-- Up on the left, down on the right: the same two groups as Alignment, so the columns line up -->
    <PropRow label="Layer order">
      <div class="grid min-w-0 flex-1 grid-cols-2 gap-2">
        <div :class="ICON_GROUP_CLASS">
          <PropIconButton label="Bring to front" @click="layerElement(LayerCommand.TOP)"><ArrowUpToLine /></PropIconButton>
          <PropIconButton label="Bring forward" @click="layerElement(LayerCommand.UP)"><ChevronUp /></PropIconButton>
        </div>
        <div :class="ICON_GROUP_CLASS">
          <PropIconButton label="Send backward" @click="layerElement(LayerCommand.DOWN)"><ChevronDown /></PropIconButton>
          <PropIconButton label="Send to back" @click="layerElement(LayerCommand.BOTTOM)"><ArrowDownToLine /></PropIconButton>
        </div>
      </div>
      <template #trailing><span class="w-6" /></template>
    </PropRow>
  </PanelSection>

  <PanelSection title="Layout">
    <PropRow label="Dimensions">
      <div class="grid min-w-0 flex-1 grid-cols-2 gap-2">
        <PropNumber
          prefix="W"
          title="Width"
          :min="1"
          :model-value="width.modelValue as number"
          @update:model-value="(value) => changeSize('width', value, false)"
          @commit="(value) => changeSize('width', value, true)"
        />
        <PropNumber
          prefix="H"
          title="Height"
          :min="1"
          :model-value="height.modelValue as number"
          @update:model-value="(value) => changeSize('height', value, false)"
          @commit="(value) => changeSize('height', value, true)"
        />
      </div>
      <template #trailing>
        <PropIconButton :label="isFixed ? 'Unlock aspect ratio' : 'Lock aspect ratio'" :active="isFixed" @click="changeFixedRatio(!isFixed)">
          <Link2 v-if="isFixed" />
          <Unlink2 v-else />
        </PropIconButton>
      </template>
    </PropRow>
  </PanelSection>
</template>


<script lang="ts" setup>
import { ref, computed, watch } from "vue";
import { storeToRefs } from "pinia";
import { AlignCommand, LayerCommand, ElementNames } from "@/types/elements";
import { useMainStore, useTemplatesStore } from "@/store";
import useCanvas from "@/views/Canvas/useCanvas";
import useHandleTool from "@/hooks/useHandleTool";
import useHandleActive from "@/hooks/useHandleActive";
import useHistorySnapshot from '@/hooks/useHistorySnapshot'
import { PanelSection, PropRow, PropNumber, PropIconButton, ICON_GROUP_CLASS, AngleIcon } from '@/components/PropertyPanel'
import {
  AlignStartVertical, AlignCenterVertical, AlignEndVertical,
  AlignStartHorizontal, AlignCenterHorizontal, AlignEndHorizontal,
  ArrowUpToLine, ArrowDownToLine, ChevronUp, ChevronDown,
  RotateCw, RotateCcw, FlipHorizontal2, FlipVertical2, Link2, Unlink2,
} from 'lucide-vue-next';

const templatesStore = useTemplatesStore();
const { alignElement, layerElement } = useHandleTool();
const { canvasObject } = storeToRefs(useMainStore());
const { handleActive } = useHandleActive();
const left = handleActive("left");
const top = handleActive("top");
const height = handleActive("height");
const width = handleActive("width");
const angle = handleActive("angle");

// ─── Size with an optional locked aspect ratio ───

const isFixed = ref(false);
let lockedRatio = 1;

const currentRatio = () => {
  const w = Number(width.value.modelValue);
  const h = Number(height.value.modelValue);
  return w > 0 && h > 0 ? h / w : 1;
};

const changeFixedRatio = (status: boolean) => {
  isFixed.value = status;
  if (status) lockedRatio = currentRatio();
};

watch(canvasObject, () => {
  if (isFixed.value) lockedRatio = currentRatio();
});

/**
 * Live feedback while a field is scrubbed: set the value and redraw, nothing
 * more. The commit goes through handleActive's onChange, which also reselects
 * the object and records the edit.
 */
const previewValue = (key: 'left' | 'top' | 'width' | 'height', value: number) => {
  const [canvas] = useCanvas();
  const target = canvasObject.value;
  if (!target || !canvas || !Number.isFinite(value)) return;
  target.set(key, value);
  target.setCoords();
  canvas.requestRenderAll();
};

const changeSize = (key: 'width' | 'height', value: number, commit: boolean) => {
  if (!Number.isFinite(value) || value <= 0) return;
  const apply = (dimension: 'width' | 'height', next: number) => {
    if (!commit) return previewValue(dimension, next);
    (dimension === 'width' ? width : height).value.onChange(next);
  };
  if (key === 'width') {
    apply('width', value);
    if (isFixed.value) apply('height', value * lockedRatio);
  } else {
    apply('height', value);
    if (isFixed.value && lockedRatio) apply('width', value / lockedRatio);
  }
};

// ─── Rotation (around the element's center) ───

const angleValue = ref<number>(Number(angle.value.modelValue) || 0);
watch(() => angle.value.modelValue, (value) => {
  angleValue.value = Number(value) || 0;
});

const rotateAroundCenter = (value: number) => {
  const target = canvasObject.value;
  if (!target) return null;
  // Elements are anchored on their top-left origin, so setting only the angle
  // would pivot them around that corner. Keep the center where it is instead.
  const center = target.getRelativeCenterPoint();
  target.set({ angle: value });
  target.setPositionByOrigin(center, "center", "center");
  return target;
};

const setAngle = (value: number, commit: boolean) => {
  const [canvas] = useCanvas();
  const target = rotateAroundCenter(value);
  if (!target || !canvas) return;
  angleValue.value = value;
  if (commit) {
    templatesStore.modifedElement(target, { angle: value, left: target.left, top: target.top });
  } else {
    target.setCoords();
    canvas.requestRenderAll();
  }
};

// Rotate 45 degrees (clockwise or counterclockwise)
const changeRotate45 = (command: "+" | "-") => {
  const target = canvasObject.value;
  if (!target) return;
  let _rotate = Math.floor(target.angle / 45) * 45;
  if (command === "+") _rotate = _rotate + 45;
  else if (command === "-") _rotate = _rotate - 45;
  if (_rotate < -180) _rotate = -180;
  if (_rotate > 180) _rotate = 180;
  setAngle(_rotate, true);
};

// ─── Flip / export visibility ───

// Check if current element is a text type
const textTypes = ['textbox', 'text', 'i-text', 'itext', 'ArcText', 'VerticalText'];
const isTextElement = computed(() => {
  return canvasObject.value && textTypes.includes(canvasObject.value.type as string);
});

const { addHistorySnapshot } = useHistorySnapshot()

const handleFlip = ref<string[]>([]);

// Watch for element changes to update flip state
watch(() => canvasObject.value, (newVal) => {
  if (!newVal) { handleFlip.value = []; return; }
  const flips: string[] = [];
  const handleType = newVal.type;
  if (handleType === ElementNames.IMAGE || handleType === ElementNames.PATH) {
    if (newVal.flipX) flips.push("flipX");
    if (newVal.flipY) flips.push("flipY");
  }
  handleFlip.value = flips;
}, { immediate: true });

const toggleFlip = (flipType: string) => {
  const [canvas] = useCanvas();
  if (!canvasObject.value) return;
  const handleType = canvasObject.value.type;

  if (handleType === ElementNames.IMAGE || handleType === ElementNames.PATH) {
    if (handleFlip.value.includes(flipType)) {
      handleFlip.value = handleFlip.value.filter(f => f !== flipType);
    } else {
      handleFlip.value.push(flipType);
    }
    canvasObject.value.flipX = handleFlip.value.includes("flipX");
    canvasObject.value.flipY = handleFlip.value.includes("flipY");
  }
  canvas.renderAll();
  addHistorySnapshot()
};
</script>
