<template>
  <div class="canvas-design-panel">
    <PanelSection title="Canvas">
      <PropRow label="Dimensions">
        <PropNumber
          prefix="W"
          title="Width"
          :min="0"
          :model-value="canvasWidth"
          @commit="(value) => { canvasWidth = value; changeTemplateWidth() }"
        />
        <PropNumber
          prefix="H"
          title="Height"
          :min="0"
          :model-value="canvasHeight"
          @commit="(value) => { canvasHeight = value; changeTemplateHeight() }"
        />
        <template #trailing>
          <PropIconButton :label="isFixed ? 'Unlock aspect ratio' : 'Lock aspect ratio'" :active="isFixed" @click="changeFixedRatio(!isFixed)">
            <Link2 v-if="isFixed" />
            <Unlink2 v-else />
          </PropIconButton>
        </template>
      </PropRow>
      <PropRow>
        <PropField label="Bleed (mm)">
          <PropNumber
            :icon="Scissors"
            title="Bleed (mm)"
            :min="0"
            :max="50"
            :precision="0"
            :disabled="unitMode !== 0"
            :model-value="clip"
            @commit="(value) => { clip = value; changeTemplateClip() }"
          />
        </PropField>
        <PropField label="Safe area (mm)">
          <PropNumber
            :icon="ShieldCheck"
            title="Safe area (mm)"
            :min="0"
            :max="50"
            :precision="0"
            :disabled="unitMode !== 0"
            :model-value="safe"
            @commit="(value) => { safe = value; changeTemplateSafe() }"
          />
        </PropField>
        <template #trailing>
          <PropIconButton :label="isRound ? 'Rounded page corners' : 'Square page corners'" :active="isRound" @click="changeWorkRound(!isRound)">
            <SquareRoundCorner />
          </PropIconButton>
        </template>
      </PropRow>
      <PropRow label="Units">
        <PropSelect
          aria-label="Units"
          :model-value="unitMode"
          :options="UNIT_OPTIONS"
          @update:model-value="(value) => (unitMode = Number(value))"
        />
        <span class="flex-1" />
        <template #trailing><span class="w-6" /></template>
      </PropRow>
    </PanelSection>

    <Backgrounds />

    <PanelSection title="Canvas mask">
      <PropRow label="Opacity">
        <PropSlider
          :model-value="opacity"
          :min="0.1"
          :max="1"
          :step="0.01"
          :multiplier="100"
          suffix="%"
          @update:model-value="(value) => { opacity = value; changeMaskOpacity() }"
        />
        <template #trailing><span class="w-6" /></template>
      </PropRow>
    </PanelSection>
  </div>
</template>

<script lang="ts" setup>
import { Rect } from "fabric";
import { storeToRefs } from "pinia";
import { toast } from '@/components/ui/toast/use-toast'
import { ref, watch, onMounted, computed } from "vue";
import { mm2px, px2unit, unit2px } from "@/utils/image";
import { useFabricStore, useMainStore, useTemplatesStore } from "@/store";
import {
  WorkSpaceClipType,
  WorkSpaceDrawType,
  WorkSpaceMaskType,
} from "@/configs/canvas";
import {
  DesignUnitMode,
  DesignSizeMode,
  MinSize,
  MaxSize,
} from "@/configs/background";
import useCanvas from "@/views/Canvas/useCanvas";
import useCommon from "@/views/Canvas/useCommon";
import Backgrounds from "../Backgrounds/index.vue";
import useHistorySnapshot from "@/hooks/useHistorySnapshot";
import useCanvasScale from '@/hooks/useCanvasScale'

import { PanelSection, PropRow, PropField, PropNumber, PropSlider, PropSelect, PropIconButton } from "@/components/PropertyPanel";
import { Link2, Scissors, ShieldCheck, SquareRoundCorner, Unlink2 } from 'lucide-vue-next';

const UNIT_OPTIONS = DesignUnitMode.map((item) => ({ label: item.name, value: item.id }));

const mainStore = useMainStore();
const templatesStore = useTemplatesStore();
const fabricStore = useFabricStore();
const { addHistorySnapshot } = useHistorySnapshot();
const { sizeMode, unitMode } = storeToRefs(mainStore);
const { currentTemplate } = storeToRefs(templatesStore);
const { clip, safe, zoom, opacity } = storeToRefs(fabricStore);
const { setCanvasSize, resetCanvas } = useCanvasScale()

const templateWidth = computed(() => {
  // const [ canvas ] = useCanvas()
  // if (!canvas) return 0
  const workWidth = currentTemplate.value.width / currentTemplate.value.zoom;
  return px2unit(workWidth, unitMode.value);
});

const templateHeight = computed(() => {
  // const [ canvas ] = useCanvas()
  // if (!canvas) return 0
  const workHeight = currentTemplate.value.height / currentTemplate.value.zoom;
  return px2unit(workHeight, unitMode.value);
});

// const canvasWidth = ref<number>(px2mm(currentTemplate.value.width / currentTemplate.value.zoom))
const canvasWidth = ref<number>(templateWidth.value);
const canvasHeight = ref<number>(templateHeight.value);

// Follow size changes made elsewhere (settings, undo, unit switch ...)
watch([templateWidth, templateHeight], ([width, height]) => {
  canvasWidth.value = width;
  canvasHeight.value = height;
});

// Fixed width/height
const isFixed = ref(false);

// Corner radius toggle (rounded / right-angle)
const isRound = ref(false);

// Grid predefined parameters
const RECENT_GRIDS = "RECENT_GRIDS";
const gridColorRecent = ref<[string[]]>([[]]);

// Get canvas size
const getCanvasSize = () => {
  let width = unit2px(Number(canvasWidth.value), unitMode.value);
  let height = unit2px(Number(canvasHeight.value), unitMode.value);
  width = width * zoom.value;
  height = height * zoom.value;
  return { width, height };
};

// Modify canvas width
const changeTemplateWidth = () => {
  const [canvas] = useCanvas();
  const workSpaceDraw = canvas
    .getObjects()
    .filter((item) => item.id === WorkSpaceDrawType)[0];
  if (!workSpaceDraw) return;
  const ratio = currentTemplate.value.height / currentTemplate.value.width;
  let { width, height } = getCanvasSize();
  if (width / zoom.value < mm2px(MinSize)) {
    toast({
      title: 'Warning',
      description: `The Minimum size limit is ${MinSize}mm`,
      variant: 'destructive'
    });
    width = mm2px(MinSize) * zoom.value;
  }
  if (width / zoom.value > mm2px(MaxSize)) {
    toast({
      title: 'Warning',
      description: `The Maximum size limit is ${MaxSize}mm`,
      variant: 'destructive'
    });
    width = mm2px(MaxSize) * zoom.value;
  }
  height = isFixed.value ? width * ratio : height;
  workSpaceDraw.set({ width: width / zoom.value, height: height / zoom.value });
  templatesStore.setSize(width, height, zoom.value);
  sizeMode.value = 2;
  canvas.renderAll();
  // resetCanvas()
  addHistorySnapshot();
};

// Modify canvas height
const changeTemplateHeight = () => {
  const [canvas] = useCanvas();
  const workSpaceDraw = canvas
    .getObjects()
    .filter((item) => item.id === WorkSpaceDrawType)[0];
  if (!workSpaceDraw) return;
  const ratio = currentTemplate.value.height / currentTemplate.value.width;
  let { width, height } = getCanvasSize();
  if (height / zoom.value < mm2px(MinSize)) {
    toast({
      title: 'Warning',
      description: `The Minimum size limit is ${MinSize}mm`,
      variant: 'destructive'
    });
    height = mm2px(MinSize) * zoom.value;
  }
  if (height / zoom.value > mm2px(MaxSize)) {
    toast({
      title: 'Warning',
      description: `The Maximum size limit is ${MaxSize}mm`,
      variant: 'destructive'
    });
    height = mm2px(MaxSize) * zoom.value;
  }
  width = isFixed.value ? height / ratio : width;
  workSpaceDraw.set({ width: width / zoom.value, height: height / zoom.value });
  templatesStore.setSize(width, height, zoom.value);
  sizeMode.value = 2;
  canvas.renderAll();
  // resetCanvas()
  addHistorySnapshot();
};

// Modify bleed size
const changeTemplateClip = async () => {
  templatesStore.setClip(clip.value);
  const { initCommon } = useCommon();
  initCommon();
  const [canvas] = useCanvas();
  canvas?.renderAll();
};

// Modify safe margin
const changeTemplateSafe = async () => {
  safe.value = Number(safe.value);
  const { initCommon } = useCommon();
  initCommon();
  const [canvas] = useCanvas();
  canvas?.renderAll();
};

// Toggle fixed aspect ratio
const changeFixedRatio = (fixedStatus: boolean) => {
  isFixed.value = fixedStatus;
};

// Toggle corner radius
const changeWorkRound = (roundStatus: boolean) => {
  const [canvas] = useCanvas();
  const workSpaceclip = canvas
    .getObjects()
    .filter(
      (item) => WorkSpaceClipType === item.id && item.isType("Rect")
    )[0] as Rect;
  let rx = 0,
    ry = 0;
  isRound.value = roundStatus;
  if (isRound.value) rx = ry = 10;
  workSpaceclip.set({ rx, ry });
  canvas.renderAll();
};

// Modify dimension unit
const changeUnitMode = async () => {
  const width = currentTemplate.value.width / currentTemplate.value.zoom;
  const heigth = currentTemplate.value.height / currentTemplate.value.zoom;
  canvasWidth.value = px2unit(width, unitMode.value);
  canvasHeight.value = px2unit(heigth, unitMode.value);
  if (unitMode.value === 0) {
    clip.value = 2;
    safe.value = 3;
  } else {
    // Bleed / safety lines are defined in mm, so they only apply in mm mode
    clip.value = safe.value = 0;
  }
  await changeTemplateClip();
  await changeTemplateSafe();
};

// React to unit changes from anywhere (settings modal, sidebar select, etc.)
watch(unitMode, changeUnitMode);



// Load recently added grids from cache
onMounted(() => {
  const recentGridCache = localStorage.getItem(RECENT_GRIDS);
  if (recentGridCache) gridColorRecent.value = JSON.parse(recentGridCache);
});

// Save recently added grids to cache
watch(
  gridColorRecent,
  () => {
    const recentGridCache = JSON.stringify(gridColorRecent.value);
    localStorage.setItem(RECENT_GRIDS, recentGridCache);
  },
  { deep: true }
);

const changeMaskOpacity = () => {
  const [canvas] = useCanvas();
  const workMask = canvas
    .getObjects()
    .filter((ele) => ele.id === WorkSpaceMaskType)[0];
  if (!workMask) return;
  workMask.set("opacity", opacity.value);
  canvas.renderAll();
};
</script>