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
      <PropRow label="Resize to">
        <PropSelect
          aria-label="Resize to a ready-made size"
          placeholder="Choose a size…"
          :model-value="null"
          :options="SIZE_OPTIONS"
          @update:model-value="(id) => resizeToPreset(String(id))"
        />
        <template #trailing><span class="w-6" /></template>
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
import { CANVAS_SIZES } from '@/configs/canvasSizes';

const UNIT_OPTIONS = DesignUnitMode.map((item) => ({ label: item.name, value: item.id }));
const SIZE_OPTIONS = CANVAS_SIZES.map((size) => ({ value: size.id, label: `${size.name} · ${size.width} × ${size.height}` }));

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

const sizeLimitToast = (limit: 'Minimum' | 'Maximum', mm: number) => toast({
  title: 'Warning',
  description: `The ${limit} size limit is ${mm}mm`,
  variant: 'destructive'
});

/** A side length in design px, kept within the editor's limits */
const clampSide = (px: number) => {
  if (px < mm2px(MinSize)) {
    sizeLimitToast('Minimum', MinSize);
    return mm2px(MinSize);
  }
  if (px > mm2px(MaxSize)) {
    sizeLimitToast('Maximum', MaxSize);
    return mm2px(MaxSize);
  }
  return px;
};

/** Gives every page a new size (design px); the elements stay where they are */
const applyPageSize = (width: number, height: number) => {
  const [canvas] = useCanvas();
  const workSpaceDraw = canvas.getObjects().find((item) => item.id === WorkSpaceDrawType);
  if (!workSpaceDraw) return;
  sizeMode.value = 2;
  workSpaceDraw.set({ width, height });
  templatesStore.setSize(width * zoom.value, height * zoom.value, zoom.value);
  canvas.renderAll();
  addHistorySnapshot();
};

// Modify canvas width
const changeTemplateWidth = () => {
  const ratio = currentTemplate.value.height / currentTemplate.value.width;
  const width = clampSide(unit2px(Number(canvasWidth.value), unitMode.value));
  const height = isFixed.value ? width * ratio : unit2px(Number(canvasHeight.value), unitMode.value);
  applyPageSize(width, height);
};

// Modify canvas height
const changeTemplateHeight = () => {
  const ratio = currentTemplate.value.height / currentTemplate.value.width;
  const height = clampSide(unit2px(Number(canvasHeight.value), unitMode.value));
  const width = isFixed.value ? height / ratio : unit2px(Number(canvasWidth.value), unitMode.value);
  applyPageSize(width, height);
};

/** One of the ready-made sizes (they're in px whatever the display unit) */
const resizeToPreset = (id: string) => {
  const preset = CANVAS_SIZES.find((size) => size.id === id);
  if (preset) applyPageSize(preset.width, preset.height);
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