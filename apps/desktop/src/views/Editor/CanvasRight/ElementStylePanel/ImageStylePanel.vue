<template>
  <div class="image-style-panel">
    <ElementPosition />

    <PanelSection title="Image">
      <template #actions>
        <FileInput @change="(files: FileList) => replaceImage(files)">
          <button type="button" :class="ICON_BUTTON_CLASS" title="Replace image" aria-label="Replace image"><ImageUp /></button>
        </FileInput>
        <PropIconButton label="Reset image style" @click="resetImage()"><RotateCcw /></PropIconButton>
      </template>

      <PropRow label="Crop">
        <button
          type="button"
          :class="TEXT_BUTTON_CLASS"
          class="flex-1"
          :disabled="isWarpedImage"
          :title="isWarpedImage ? 'Reset the warp to crop this image' : 'Crop freely'"
          @click="clipImage"
        >
          <Crop /><span>Free</span>
        </button>
        <Popover v-model:open="showCropPopover">
          <PopoverTrigger as-child>
            <button
              type="button"
              :class="TEXT_BUTTON_CLASS"
              class="flex-1"
              :disabled="isWarpedImage"
              :title="isWarpedImage ? 'Reset the warp to crop this image' : 'Crop to a shape or ratio'"
            >
              <Shapes /><span>Shape</span>
            </button>
          </PopoverTrigger>
          <PropPopover title="Crop to shape" :width="248">
            <div :class="POPOVER_SECTION_CLASS">
              <div class="grid grid-cols-6 gap-1">
                <button
                  v-for="(item, key) in CLIPPATHS"
                  :key="key"
                  type="button"
                  :title="String(key)"
                  class="group flex aspect-square items-center justify-center rounded-[5px] bg-prop-box transition-colors hover:bg-prop-box-hover focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-prop-border-strong"
                  @click="presetImageClip(key)"
                >
                  <svg width="16" height="16" viewBox="-10 -10 20 20" class="text-prop-icon transition-colors group-hover:text-prop-value">
                    <path
                      vector-effect="non-scaling-stroke"
                      stroke-linecap="round"
                      stroke-linejoin="round"
                      stroke-miterlimit="8"
                      fill="transparent"
                      stroke="currentColor"
                      stroke-width="1.5"
                      :d="item.createPath(20, 20)"
                    />
                  </svg>
                </button>
              </div>
            </div>
            <div :class="POPOVER_SECTION_CLASS">
              <!-- All ratios in one grid (the categories only group the data, not the layout) -->
              <div class="grid grid-cols-4 gap-1">
                <button
                  v-for="item in RATIO_OPTIONS"
                  :key="item.key"
                  type="button"
                  class="flex h-6 items-center justify-center rounded-[5px] bg-prop-box text-[11px] tabular-nums text-prop-label transition-colors hover:bg-prop-box-hover hover:text-prop-value focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-prop-border-strong"
                  @click="presetImageClip('rect', item.ratio)"
                >
                  {{ item.key }}
                </button>
              </div>
            </div>
          </PropPopover>
        </Popover>
        <template #trailing><span class="w-6" /></template>
      </PropRow>

      <!-- Filters and adjustments float beside the panel, like Figma's image settings -->
      <PropRow>
        <Popover>
          <PopoverTrigger as-child>
            <button type="button" :class="TEXT_BUTTON_CLASS" class="flex-1">
              <Wand2 /><span>Edit image</span>
            </button>
          </PopoverTrigger>
          <PropPopover :width="264">
            <template #header>
              <div :class="SEGMENTED_CLASS" class="w-[150px]" role="tablist" aria-label="Edit image">
                <button
                  v-for="tab in EDIT_TABS"
                  :key="tab.value"
                  type="button"
                  role="tab"
                  :class="SEGMENT_CLASS"
                  :aria-selected="editTab === tab.value"
                  :data-active="editTab === tab.value || undefined"
                  @click="editTab = tab.value"
                >{{ tab.label }}</button>
              </div>
            </template>
            <UnifiedEffects :section="editTab" />
          </PropPopover>
        </Popover>
        <template #trailing><span class="w-6" /></template>
      </PropRow>
    </PanelSection>

    <ElementOpacity :corners="cornerState" :max-corner-radius="maxCornerRadius" @update:corners="onCornerStateChange" />
    <ElementMask />
    <ElementStroke />
    <ElementShadow />
    <ElementWarp />
    <ImageColorPalette />
  </div>
</template>

<script lang="ts" setup>
import { ref, computed, onMounted, onBeforeUnmount, watch, toRaw } from "vue";
import { storeToRefs } from "pinia";
import { useMainStore, useTemplatesStore } from "@/store";
import { CLIPPATHS, ClipPathType } from "@/configs/images";
import { ImageElement } from "@/types/canvas";
import { ratioClipOptions } from "@/configs/images";

/** Every ratio, flat: the popover shows them in one grid */
const RATIO_OPTIONS = ratioClipOptions.flatMap((group) => group.children);
import { getImageDataURL } from "@/utils/image";
import { propertiesToInclude } from "@/configs/canvas";
import { Image } from "fabric";
import { Popover, PopoverTrigger } from "@/components/ui/popover";
import { Crop, ImageUp, RotateCcw, Shapes, Wand2 } from "lucide-vue-next";
import {
  PanelSection, PropRow, PropIconButton, PropPopover,
  ICON_BUTTON_CLASS, TEXT_BUTTON_CLASS, SEGMENTED_CLASS, SEGMENT_CLASS, POPOVER_SECTION_CLASS,
} from "@/components/PropertyPanel";
import useHandleTool from "@/hooks/useHandleTool";
import useHistorySnapshot from "@/hooks/useHistorySnapshot";
import { AlignCommand, LayerCommand } from "@/types/elements";
import ElementPosition from "../Components/ElementPosition.vue";
import ElementStroke from "../Components/ElementStroke.vue";
import ElementShadow from "../Components/ElementShadow.vue";
import ElementMask from "../Components/ElementMask.vue";
import ElementOpacity from "../Components/ElementOpacity.vue";
import ImageColorPalette from "../Components/ImageColorPalette.vue";
import UnifiedEffects from "../Components/UnifiedEffects.vue";
import ElementWarp from "../Components/ElementWarp.vue";
import { isWarped, type WarpHost } from "@/extension/warp";
import type { CornerValues } from "../Components/ElementOpacity.vue";
import { hasIndividualCorners, setIndividualCorners, clearIndividualCorners } from "@/extension/util/cornerClip";
import useCanvas from "@/views/Canvas/useCanvas";

const mainStore = useMainStore();
const templatesStore = useTemplatesStore();
const [canvas] = useCanvas();
const { canvasObject } = storeToRefs(mainStore);
type ExtendedImage = Image & {
  __isCropping?: boolean;
  _cropKey?: ClipPathType;
  cropKey?: ClipPathType;
  cropPath?: string;
  setCropCoords?: (width: number, height: number) => void;
  resetCropModeAnchors?: () => void;
  rx?: number;
  ry?: number;
};

const handleElement = computed(() => canvasObject.value as ExtendedImage);

// Cropping works on the plain image, so it waits until the warp is reset
const warpRevision = ref(0);
const bumpWarpRevision = () => warpRevision.value++;
const isWarpedImage = computed(() => {
  void warpRevision.value;
  return !!handleElement.value && isWarped(toRaw(handleElement.value) as unknown as WarpHost);
});
const showCropPopover = ref(false);

const EDIT_TABS = [
  { value: "filters", label: "Filters" },
  { value: "adjust", label: "Adjust" },
] as const;
const editTab = ref<"filters" | "adjust">("filters");

const cornerRadius = ref(0)
const cornerIndividual = ref(false)
const cornerValues = ref<CornerValues>({ tl: 0, tr: 0, bl: 0, br: 0 })

const cornerState = computed(() => ({
  uniform: cornerRadius.value,
  corners: cornerValues.value,
  individual: cornerIndividual.value,
}))

const maxCornerRadius = computed(() => {
  const element = handleElement.value;
  if (!element) return 0;
  const width = element.width ?? getOriginalDimension(element, "width");
  const height = element.height ?? getOriginalDimension(element, "height");
  if (!width || !height) return 0;
  return Math.round(Math.min(width, height) / 2);
});

const { alignElement, layerElement } = useHandleTool();
const { undo, redo } = useHistorySnapshot();

const getOriginalDimension = (element: ExtendedImage, dimension: "width" | "height") => {
  const fnName = dimension === "width" ? "getOriginalElementWidth" : "getOriginalElementHeight";
  const fn = (element as any)[fnName];
  if (typeof fn === "function") {
    const value = fn.call(element);
    return typeof value === "number" && !Number.isNaN(value) ? value : 0;
  }
  const fallback = (element as any)[dimension];
  return typeof fallback === "number" && !Number.isNaN(fallback) ? fallback : 0;
};

const updateCornerRadiusState = (element?: ExtendedImage) => {
  if (!element) {
    cornerRadius.value = 0
    cornerIndividual.value = false
    cornerValues.value = { tl: 0, tr: 0, bl: 0, br: 0 }
    return
  }
  if (hasIndividualCorners(element)) {
    cornerIndividual.value = true
    const el = element as any
    cornerValues.value = {
      tl: typeof el.tlRx === 'number' ? el.tlRx : 0,
      tr: typeof el.trRx === 'number' ? el.trRx : 0,
      bl: typeof el.blRx === 'number' ? el.blRx : 0,
      br: typeof el.brRx === 'number' ? el.brRx : 0,
    }
    cornerRadius.value = Math.max(el.tlRx ?? 0, el.trRx ?? 0, el.blRx ?? 0, el.brRx ?? 0)
  } else {
    cornerIndividual.value = false
    const current = typeof element.rx === 'number' ? element.rx : typeof element.ry === 'number' ? element.ry : 0
    cornerRadius.value = Math.round(current || 0)
    cornerValues.value = { tl: cornerRadius.value, tr: cornerRadius.value, bl: cornerRadius.value, br: cornerRadius.value }
  }
}

const onCornerStateChange = (state: { uniform: number; corners: CornerValues; individual: boolean }) => {
  const element = handleElement.value
  if (!element || !canvas) return

  const max = maxCornerRadius.value
  const cap = (v: number) => Math.max(0, Math.min(Math.round(v), max))

  cornerRadius.value = cap(state.uniform)
  cornerIndividual.value = state.individual
  cornerValues.value = { tl: cap(state.corners.tl), tr: cap(state.corners.tr), bl: cap(state.corners.bl), br: cap(state.corners.br) }

  const props: Record<string, any> = { dirty: true }

  if (state.individual) {
    // Individual mode: store per-corner radii, clear uniform rx/ry
    props.tlRx = cornerValues.value.tl
    props.trRx = cornerValues.value.tr
    props.blRx = cornerValues.value.bl
    props.brRx = cornerValues.value.br
    if (cornersAllZero()) {
      // All zeros → revert to uniform with 0
      props.rx = 0
      props.ry = 0
    } else {
      props.rx = 0
      props.ry = 0
    }
  } else {
    // Uniform mode: clear individual props, set rx/ry
    props.rx = cornerRadius.value
    props.ry = cornerRadius.value
    props.tlRx = undefined
    props.trRx = undefined
    props.blRx = undefined
    props.brRx = undefined
  }

  element.set(props)
  element.setCoords()
  canvas.renderAll()
  templatesStore.modifedElement(element, props)
}

const cornersAllZero = () =>
  cornerValues.value.tl === 0 && cornerValues.value.tr === 0 && cornerValues.value.bl === 0 && cornerValues.value.br === 0

const applyAspectRatio = (ratio: number) => {
  const element = handleElement.value;
  if (!element || ratio <= 0 || !canvas) return;

  const originalWidth = getOriginalDimension(element, "width");
  const originalHeight = getOriginalDimension(element, "height");
  if (!originalWidth || !originalHeight) return;

  const currentWidth = Math.min(element.width ?? originalWidth, originalWidth);
  const currentHeight = Math.min(element.height ?? originalHeight, originalHeight);

  let targetWidth = currentWidth;
  let targetHeight = targetWidth * ratio;

  if (targetHeight > originalHeight) {
    targetHeight = Math.min(originalHeight, currentHeight);
    targetWidth = targetHeight / ratio;
  }

  targetWidth = Math.max(1, Math.min(targetWidth, originalWidth));
  targetHeight = Math.max(1, Math.min(targetHeight, originalHeight));

  if (!element.__isCropping) {
    element.__isCropping = true;
  }

  element.cropKey = undefined;
  element.cropPath = undefined;
  element.clipPath = undefined;
  element.setCropCoords?.(targetWidth, targetHeight);
  element.set({ width: targetWidth, height: targetHeight });
  element.resetCropModeAnchors?.();
  element.setCoords();
};

// Open free cropping
const clipImage = () => {
  if (!handleElement.value) return;
  handleElement.value.set({
    __isCropping: true,
    clipPath: undefined,
    cropPath: undefined,
  });
  canvas.renderAll();
  showCropPopover.value = false;
};

// Preset cropping
const presetImageClip = (key: ClipPathType, ratio = 0) => {
  if (!handleElement.value) return;
  
  // Aspect ratio crop (shape fixed as rectangle)
  if (ratio) {
    applyAspectRatio(ratio);
  }
  // Shape crop (keep current crop range)
  else {
    handleElement.value.set({ __isCropping: true, _cropKey: key });
    canvas.renderAll();
  }
  showCropPopover.value = false;
};

// Replace image (keep current style)
const replaceImage = (files: FileList) => {
  const imageFile = files[0];
  if (!imageFile) return;
  getImageDataURL(imageFile).then((dataURL) => {
    const props = { src: dataURL };
    handleElement.value.setSrc(dataURL);
    templatesStore.updateElement({ id: handleElement.value.id, props });
  });
};

// Reset image: clear all styles
const resetImage = () => {
  handleElement.value.filters = [];
  handleElement.value.applyFilters();
  // @ts-ignore
  const props = handleElement.value.toObject(propertiesToInclude) as ImageElement;
  templatesStore.updateElement({ id: props.id, props });
};

// Set image as background
const setBackgroundImage = () => {
  // Future implementation
};

const handleSelectionChange = () => {
  const element = canvas?._activeObject as ExtendedImage | undefined;
  updateCornerRadiusState(element);
};

const handleObjectModified = (event: any) => {
  if (event?.action !== "cropImage") return;
  updateCornerRadiusState(event.target as ExtendedImage | undefined);
};

const handleCanvasDoubleClick = () => {
  requestAnimationFrame(() => {
    handleSelectionChange();
  });
};

watch(
  () => canvasObject.value,
  (element) => {
    updateCornerRadiusState(element as ExtendedImage | undefined);
  },
  { immediate: true }
);

watch(
  () => [handleElement.value?.rx, handleElement.value?.ry],
  () => {
    updateCornerRadiusState(handleElement.value);
  }
);

onMounted(() => {
  canvas?.on("selection:created", handleSelectionChange);
  canvas?.on("selection:updated", handleSelectionChange);
  canvas?.on("selection:cleared", handleSelectionChange);
  canvas?.on("mouse:dblclick", handleCanvasDoubleClick);
  canvas?.on("object:modified", handleObjectModified);
  canvas?.on("object:modified", bumpWarpRevision);
  canvas?.on("warp:changed" as any, bumpWarpRevision);
  updateCornerRadiusState(canvasObject.value as ExtendedImage | undefined);
});

onBeforeUnmount(() => {
  canvas?.off("selection:created", handleSelectionChange);
  canvas?.off("selection:updated", handleSelectionChange);
  canvas?.off("selection:cleared", handleSelectionChange);
  canvas?.off("mouse:dblclick", handleCanvasDoubleClick);
  canvas?.off("object:modified", handleObjectModified);
  canvas?.off("object:modified", bumpWarpRevision);
  canvas?.off("warp:changed" as any, bumpWarpRevision);
});
</script>