<template>
  <!--
    Fill, like Figma's: the element's own fill (solid, gradient, image or
    grid, picked in its paint popover) with any stacked fill layers above it
    (the top row paints on top). + adds the fill, then a layer; each row can
    be hidden or removed.
  -->
  <PanelSection title="Fill" :empty="isEmpty" @add="addFill">
    <template #actions>
      <PropIconButton v-if="canAdd" :label="hasPrimary ? 'Add fill layer' : 'Add fill'" @click="addFill"><Plus /></PropIconButton>
    </template>

    <!-- Stacked fill layers, topmost first -->
    <PropLayerRow
      v-for="layer in fillLayers"
      :key="layer.id"
      name="fill layer"
      :visible="layer.visible !== false"
      @toggle="updateLayer(layer.id, { visible: layer.visible === false })"
      @remove="removeLayer(layer.id)"
    >
      <PropColor label="Fill layer" alpha :model-value="layer.fill" @update:model-value="(fill) => updateLayer(layer.id, { fill })" />
    </PropLayerRow>

    <!-- The element's own fill -->
    <PropLayerRow v-if="hasPrimary" name="fill" :visible="!primaryHidden" @toggle="togglePrimary" @remove="removePrimary">
      <PropColor
        label="Fill"
        :alpha="paintKind === 0"
        :model-value="solidFill"
        :swatch="paintSwatch"
        :text="paintText"
        @update:model-value="(color) => updateBackground({ color, fill: color })"
      >
        <template #popover>
          <PropPopover :width="256">
            <template #header>
              <div :class="SEGMENTED_CLASS" class="w-[148px]" role="tablist" aria-label="Fill type">
                <button
                  v-for="option in FILL_TYPES"
                  :key="option.value"
                  type="button"
                  role="tab"
                  :class="SEGMENT_CLASS"
                  :title="option.label"
                  :aria-label="option.label"
                  :aria-selected="paintKind === option.value"
                  :data-active="paintKind === option.value || undefined"
                  @click="selectFillType(option.value)"
                ><component :is="option.icon" /></button>
              </div>
            </template>

            <!-- Solid -->
            <ColorPicker v-if="paintKind === 0" :model-value="solidFill || '#ffffff'" @update:model-value="(color: string) => updateBackground({ color, fill: color })" />

            <!-- Gradient -->
            <template v-else-if="paintKind === 2">
              <div :class="POPOVER_SECTION_CLASS">
                <PropRow label="Type">
                  <PropSelect
                    aria-label="Gradient type"
                    :model-value="background.gradientType"
                    :options="GRADIENT_TYPE_OPTIONS"
                    @update:model-value="(value) => { background.gradientType = String(value) as any; changeGradientType() }"
                  />
                </PropRow>
                <PropRow v-if="background.gradientType === 'linear'" label="Angle">
                  <PropNumber
                    :icon="AngleIcon"
                    title="Angle"
                    suffix="°"
                    :min="0"
                    :max="360"
                    :model-value="gradientRotate"
                    @update:model-value="handleGradientRotateUpdate"
                  />
                </PropRow>
                <div class="grid max-h-[84px] grid-cols-8 gap-1 overflow-y-auto p-px">
                  <button
                    v-for="item in GradientColorLibs"
                    :key="item.name"
                    type="button"
                    :title="item.name"
                    :aria-label="'Gradient ' + item.name"
                    class="aspect-square rounded-[4px] ring-1 ring-inset ring-black/10 transition-transform hover:scale-110 focus-visible:outline-none dark:ring-white/10"
                    :class="background.gradientName === item.name && 'outline outline-[1.5px] outline-offset-1 outline-prop-value'"
                    :style="{ background: gradientCss(item.colors, background.gradientType) }"
                    @click.stop="changeGradientName(item.name)"
                  />
                </div>
              </div>
              <div :class="POPOVER_SECTION_CLASS">
                <PropRow
                  v-for="(item, index) in background.gradientColor"
                  :key="index"
                  :label="'Stop ' + Math.round(item.offset * 100) + '%'"
                >
                  <PropColor :label="'Color stop ' + (index + 1)" :model-value="item.color" @update:model-value="(color) => updateGradientBackground(index, color)" />
                </PropRow>
                <PropRow label="Offset">
                  <PropNumber prefix="X" title="Horizontal offset" suffix="%" :min="0" :max="100" :model-value="Math.round(gradientOffsetX * 100)" @update:model-value="(value) => handleGradientOffsetXUpdate(value / 100)" />
                  <PropNumber prefix="Y" title="Vertical offset" suffix="%" :min="0" :max="100" :model-value="Math.round(gradientOffsetY * 100)" @update:model-value="(value) => handleGradientOffsetYUpdate(value / 100)" />
                </PropRow>
              </div>
            </template>

            <!-- Image -->
            <div v-else-if="paintKind === 1" :class="POPOVER_SECTION_CLASS">
              <FileInput class="block" @change="(files: FileList) => uploadBackgroundImage(files)">
                <button
                  type="button"
                  class="bg-checker group relative flex aspect-[4/3] w-full items-center justify-center overflow-hidden rounded-[5px] bg-cover bg-center ring-1 ring-inset ring-black/10 dark:ring-white/15"
                  :style="background.imageURL ? { backgroundImage: 'url(' + background.imageURL + ')' } : {}"
                  :aria-label="background.imageURL ? 'Replace fill image' : 'Upload fill image'"
                >
                  <span
                    class="flex items-center gap-1.5 rounded-[5px] bg-prop-popover/90 px-2 py-1 text-[11px] text-prop-value shadow-sm transition-opacity group-hover:opacity-100"
                    :class="background.imageURL ? 'opacity-0' : 'opacity-100'"
                  >
                    <ImagePlus class="h-3.5 w-3.5" />{{ background.imageURL ? 'Replace image' : 'Upload image' }}
                  </span>
                </button>
              </FileInput>
              <PropRow label="Size">
                <PropSelect
                  aria-label="Image size"
                  :model-value="background.imageSize"
                  :options="IMAGE_SIZE_OPTIONS"
                  @update:model-value="(value) => { background.imageSize = value as BackgroundElement['imageSize']; changeImageSize() }"
                />
              </PropRow>
            </div>

            <!-- Generated grid -->
            <div v-else-if="paintKind === 3" :class="POPOVER_SECTION_CLASS">
              <GridFillControls
                :mode="gridColorMode"
                :strength="gridStrengthRef"
                :variance="gridVarianceRef"
                :size="gridSizeRef"
                :recent="gridColorRecent"
                @update:mode="changeGridColorMode"
                @update:strength="changeGridStrength"
                @update:variance="changeGridVariance"
                @update:size="changeGridSize"
                @pick="changeGridColor"
                @randomize="generateGridBackgroundRandom"
                @random-colors="generateGridBackgroundRandColor"
                @add-custom="showGridColorSelf"
              />
            </div>
          </PropPopover>
        </template>
      </PropColor>
    </PropLayerRow>

    <GridFill v-model:visible="gridColorDialog" @close="hideGridColorSelf" @save="saveGridColorSelf"></GridFill>
  </PanelSection>
</template>

<script lang="ts" setup>
import { ref, computed, watch, onMounted, onActivated } from "vue";
import { useMainStore, useTemplatesStore } from "@/store";
import { storeToRefs } from "pinia";
import { debounce } from "lodash-es";
import { Gradient, Pattern, util } from "fabric";
import { TransparentFill, BackgroundFillMode, BackgroundFillImageMode, BackgroundFillGridMode, BackgroundFillGradientMode } from "@/configs/background";
import { GridColorLibs } from "@/configs/colorGrid";
import { GradientColorLibs } from "@/configs/colorGradient";

import { GradientCoords } from "@/types/elements";

import { BackgroundElement, CanvasElement, TextboxElement } from "@/types/canvas";
import { getRandomNum } from "@/utils/common";
import { getImageDataURL } from "@/utils/image";
import trianglify from "@/plugins/trianglify/trianglify";
import useCanvas from "@/views/Canvas/useCanvas";
import GridFill from "./GridFill.vue";
import GridFillControls from "./GridFillControls.vue";
import type { ColorStop } from "@/types/elements";
import {
  PanelSection, PropRow, PropNumber, PropColor, PropSelect, PropIconButton, PropPopover, PropLayerRow, AngleIcon, SolidFillIcon, GradientFillIcon,
  SEGMENTED_CLASS, SEGMENT_CLASS, POPOVER_SECTION_CLASS,
} from "@/components/PropertyPanel";
import ColorPicker from "@/components/ColorPicker/index.vue";
import { Grid3x3, Image as ImageIcon, ImagePlus, Plus } from "lucide-vue-next";
import useRichText from "@/hooks/useRichText";
import {
  EFFECT_FILL, supportsPaintLayer, isPaintHidden, hiddenPaint, hidePaint, showPaint, dropHiddenPaint,
} from "@/extension/effects/paintLayers";
import { useLayerElement, newFillLayer, isTextElement } from "../Components/layers";

/** Fill types, in the order of the paint popover's tabs (ids match BackgroundFillMode) */
const FILL_TYPES = [
  { value: 0, label: "Solid", icon: SolidFillIcon },
  { value: 2, label: "Gradient", icon: GradientFillIcon },
  { value: 1, label: "Image", icon: ImageIcon },
  { value: 3, label: "Grid", icon: Grid3x3 },
];

const IMAGE_SIZE_OPTIONS = BackgroundFillImageMode.map((item) => ({ label: item.name, value: item.id }));
const GRADIENT_TYPE_OPTIONS = BackgroundFillGradientMode.map((item) => ({ label: item.name.replace(/\s*Gradient$/, ""), value: item.value }));

const gradientCss = (stops: ColorStop[], type?: string) => {
  const list = stops.map((stop) => `${stop.color} ${stop.offset * 100}%`).join(", ");
  if (type === "radial") return `radial-gradient(circle, ${list})`;
  return `linear-gradient(90deg, ${list})`;
};

defineProps<{
  embedded?: boolean
}>()

const mainStore = useMainStore();
const templatesStore = useTemplatesStore();
const { canvasObject } = storeToRefs(mainStore);

// Gradient offsets
const gradientRotate = ref(0);
const gradientOffsetX = ref(0);
const gradientOffsetY = ref(0);

// Grid predefined parameters
const RECENT_GRIDS = "RECENT_GRIDS";
const gridColorRecent = ref<[string[]]>([[]]);
const isGridLibData = ref(true);
const gridColorMode = ref<"interpolateLinear" | "sparkle" | "shadows">("sparkle");
const gridSizeRef = ref(0.15);
const gridColorsRef = ref<string[]>(GridColorLibs[0].color);
const gridStrengthRef = ref(0.5);
const gridVarianceRef = ref(0.5);
const gridColorDialog = ref(false);



// Load recently added grid cache
onMounted(() => {
  const recentGridCache = localStorage.getItem(RECENT_GRIDS);
  if (recentGridCache) gridColorRecent.value = JSON.parse(recentGridCache);
});

// Save recently added grid cache
watch(gridColorRecent, () => {
  const recentGridCache = JSON.stringify(gridColorRecent.value);
  localStorage.setItem(RECENT_GRIDS, recentGridCache);
}, 
{ deep: true }
);

const handleElement = computed(() => {
  // canvasObject.value.fill can be string | Pattern | Gradient - narrow before accessing props
  const fill = (canvasObject.value as any)?.fill
  if (fill && typeof fill !== 'string') {
    gradientRotate.value = fill.gradientRotate ?? 0
    const w = (canvasObject.value as any)?.width ?? 1
    const h = (canvasObject.value as any)?.height ?? 1
    gradientOffsetX.value = (fill.offsetX ?? 0) / w
    gradientOffsetY.value = (fill.offsetY ?? 0) / h
  } else {
    gradientRotate.value = 0
    gradientOffsetX.value = 0
    gradientOffsetY.value = 0
  }
  return canvasObject.value as CanvasElement;
});

const background = computed(() => {
  if (!handleElement.value) {
    return {
      fillType: 0,
      fill: "#fff",
    } as BackgroundElement;
  }
  if (!handleElement.value.background) {
    return {
      fillType: 0,
      fill: handleElement.value.fill,
      color: (handleElement.value as TextboxElement).color,
    } as BackgroundElement;
  }
  return handleElement.value.background;
});

// derived string color for components that expect a string
const solidFill = computed(() => {
  const f = (background.value as any).fill
  if (typeof f === 'string') return f
  return (background.value as any).color || '#ffffff'
})

// ─── The fill list: own fill + stacked fill layers ───

const { layersOf, redraw, addLayer, updateLayer, removeLayer } = useLayerElement();
const rich = useRichText();

/** Fill layers, topmost first (they paint in list order, the last on top) */
const fillLayers = computed(() => [...layersOf(EFFECT_FILL)].reverse());
const canStack = computed(() => supportsPaintLayer(canvasObject.value, "fill"));

const primaryHidden = computed(() => isPaintHidden(canvasObject.value, "fill"));
const isNoFill = (fill: unknown) => !fill || fill === "transparent";
const hasPrimary = computed(() => !!canvasObject.value && (primaryHidden.value || !isNoFill((canvasObject.value as any).fill)));
const isEmpty = computed(() => !hasPrimary.value && fillLayers.value.length === 0);
const canAdd = computed(() => !hasPrimary.value || canStack.value);

/** What the own fill is: 0 solid, 1 image, 2 gradient, 3 grid */
const paintKind = computed(() => {
  const fill = primaryHidden.value ? hiddenPaint(canvasObject.value, "fill") : (canvasObject.value as any)?.fill;
  const type = Number(background.value.fillType ?? 0);
  // A gradient / pattern that came without fill settings (imported ...) still shows as one
  if (type === 0 && fill && typeof fill === "object") return (fill as any).colorStops ? 2 : 1;
  return type;
});

const paintSwatch = computed(() => {
  if (paintKind.value === 2) {
    const fill = (primaryHidden.value ? hiddenPaint(canvasObject.value, "fill") : (canvasObject.value as any)?.fill) as any;
    const stops = (background.value.gradientColor as ColorStop[] | undefined) ?? fill?.colorStops;
    return stops?.length ? gradientCss(stops, background.value.gradientType) : undefined;
  }
  if (paintKind.value === 1 && background.value.imageURL) return `center / cover url(${background.value.imageURL})`;
  if (paintKind.value === 3 && background.value.gaidImageURL) return `center / cover url(${background.value.gaidImageURL})`;
  return undefined;
});

const paintText = computed(() => {
  if (paintKind.value === 2) return background.value.gradientType === "radial" ? "Radial" : "Linear";
  if (paintKind.value === 1) return "Image";
  if (paintKind.value === 3) return "Grid";
  return undefined;
});

const selectFillType = (type: number) => {
  if (type === paintKind.value) return;
  background.value.fillType = type;
  changeBackgroundType(type);
};

const addFill = () => {
  const target = canvasObject.value;
  if (!target) return;
  if (!hasPrimary.value) {
    const color = isTextElement(target) ? "#000000" : "#D9D9D9";
    updateBackground({ fillType: 0, color, fill: color });
    return;
  }
  if (canStack.value) addLayer(newFillLayer("rgba(217, 217, 217, 0.5)"));
};

const togglePrimary = async () => {
  const target = canvasObject.value;
  if (!target) return;
  if (primaryHidden.value) await showPaint(target, "fill");
  else hidePaint(target, "fill");
  redraw();
};

const removePrimary = () => {
  const target = canvasObject.value;
  if (!target) return;
  dropHiddenPaint(target, "fill");
  // Text keeps a transparent fill so its fill layers still draw
  target.set({ fill: isTextElement(target) ? "transparent" : "" } as any);
  redraw();
};

/** Text color goes through the text tools (selection, rich text styles ...) */
const setTextColor = (fill: string) => {
  const target = canvasObject.value as any;
  if (rich.textbox.value) return rich.setColor(fill);
  if (target.isEditing) target.setSelectionStyles({ fill });
  else templatesStore.modifedElement(target, { fill, color: fill });
};

// Hide background image element
const removeBackgroundElement = () => {
  const [canvas] = useCanvas();
  canvas.set("backgroundImage", null);
  canvas.renderAll();
};

// Set background type: solid, image, gradient, grid
const changeBackgroundType = (type: number) => {
  // Solid color
  if (type === 0) {
    const elementBackground: BackgroundElement = {
      ...background.value,
      fillType: type,
      fill: background.value.color || "#fff",
    };
    updateBackground(elementBackground);
  }
  // Image
  else if (type === 1) {
    const elementBackground: BackgroundElement = {
      ...background.value,
      fillType: type,
      fill: background.value.fill,
      imageURL: background.value.imageURL || "",
      imageSize: background.value.imageSize || "cover",
    };
    updateBackground(elementBackground);
    generateImageBackground();
  }
  // Grid
  else if (type === 3) {
    const elementBackground: BackgroundElement = {
      ...background.value,
      fillType: type,
      fill: background.value.fill,
      gaidImageURL: background.value.gaidImageURL || "",
    };
    updateBackground(elementBackground);
    generateGridBackground();
  }
  // Gradient
  else {
    const elementBackground: BackgroundElement = {
      ...background.value,
      fillType: 2,
      gradientType: background.value.gradientType || "linear",
      gradientColor: background.value.gradientColor || GradientColorLibs[0].colors,
      gradientName: background.value.gradientName || GradientColorLibs[0].name,
    };
    updateBackground(elementBackground);
    generateGradientBackground();
  }
};

// Set background
const updateBackground = (props: Partial<BackgroundElement>) => {
  const target = canvasObject.value;
  if (!target) return;
  // A new fill replaces one that was hidden
  if (props.fill !== undefined) dropHiddenPaint(target, "fill");
  const { opacity: _opacity, ...settings } = props;
  const nextBackground = { ...background.value, ...settings };
  const fillType = settings.fillType ?? background.value.fillType;
  if (isTextElement(target) && typeof settings.fill === "string") {
    setTextColor(settings.fill);
    target.set({ fillType, background: nextBackground } as any);
    return;
  }
  const color = settings.color ? settings.color : (handleElement.value as TextboxElement).color;
  const changes: Record<string, any> = { color, fillType, background: nextBackground };
  if (settings.fill !== undefined) changes.fill = settings.fill;
  templatesStore.modifedElement(target, changes);
};

// Update uploaded background
const generateImageBackground = async () => {
  const imageURL = background.value.imageURL;
  if (!imageURL) return;
  if (background.value.imageSize === "repeat") {
    const source = await util.loadImage(imageURL);
    const elementPattern = new Pattern({ source, repeat: "repeat" });
    updateBackground({ fill: elementPattern, imageURL });
  } else {
    const source = await util.loadImage(imageURL);
    // const { width, height } = await getImageSize(imageURL)
    if (!handleElement.value) return;
    // source.width = handleElement.value.width
    // source.height = handleElement.value.height
    // source.style.width = handleElement.value.width + 'px'
    // source.style.height = handleElement.value.height + 'px'
    // source.style.transform = 'scale(0.1)'
    const elementPattern = new Pattern({ source, repeat: "no-repeat" });
    updateBackground({ fill: elementPattern, imageURL });
  }
};

// Upload background image
const uploadBackgroundImage = async (files: FileList) => {
  const imageFile = files[0];
  if (!imageFile) return;
  background.value.imageURL = await getImageDataURL(imageFile);
  generateImageBackground();
};

// Change image size
const changeImageSize = () => {
  generateImageBackground();
};

// Change gradient name
const changeGradientName = (gradientName: string) => {
  const gradientColorLib = GradientColorLibs.filter((item) => item.name === gradientName)[0];
  if (gradientColorLib) {
    background.value.gradientName = gradientName;
    updateBackground({ gradientColor: gradientColorLib.colors });
    generateGradientBackground();
  }
};

// Change gradient type
const changeGradientType = () => {
  updateBackground({ gradientType: background.value.gradientType });
  generateGradientBackground();
};

// Update gradient color
const updateGradientBackground = (index: number, color: string) => {
  const gradientBackgroundColor = background.value.gradientColor;
  if (gradientBackgroundColor) {
    gradientBackgroundColor[index].color = color;
    updateBackground({ gradientColor: gradientBackgroundColor });
    generateGradientBackground();
  }
};

// Calculate rotated gradient coordinates
const rotateRectangle = (width: number, height: number, gradientRotate: number) => {
  const proportion = (gradientRotate % 180) / 180;
  let x1 = width * proportion;
  let x2 = width - x1;
  const y1 = gradientRotate <= 180 ? 0 : height;
  const y2 = height - y1;
  if (gradientRotate >= 180) {
    [x2, x1] = [x1, x2];
  }
  // Return rotated coordinates
  return { x1, y1, x2, y2 };
};

// Generate gradient background
const generateGradientBackground = () => {
  if (!handleElement.value) return;
  const width = handleElement.value.width;
  const height = handleElement.value.height;
  let coords: GradientCoords = { x1: 0, y1: 0, x2: width, y2: 0 };
  if (background.value.gradientType !== "linear") {
    coords = { r1: 0, r2: height / 2, x1: width / 2, y1: height / 2, x2: width / 2, y2: height / 2 };
  } else {
    coords = rotateRectangle(width, height, gradientRotate.value);
  }
  const rotateCos = Math.cos((gradientRotate.value * Math.PI) / 180.0);
  const rotateSin = Math.sin((gradientRotate.value * Math.PI) / 180.0);
  const gradient = new Gradient({
    type: background.value.gradientType,
    colorStops: background.value.gradientColor || GradientColorLibs[0].colors,
    coords: coords,
    offsetX: gradientOffsetX.value * width,
    offsetY: gradientOffsetY.value * height,
    gradientUnits: "pixels",
    gradientTransform: [rotateCos, rotateSin, -1 * rotateSin, rotateCos, 0, 0],
  });
  ;(gradient as any).gradientRotate = gradientRotate.value;

  updateBackground({ fill: gradient });
};

// Slider handlers (accept Arrayable<number>)
const handleGradientRotateUpdate = (val: number | number[] | undefined) => {
  if (!val) return
  const v = Array.isArray(val) ? val[0] : val
  gradientRotate.value = v as number
  generateGradientBackground()
}

const handleGradientOffsetXUpdate = (val: number | number[] | undefined) => {
  if (!val) return
  const v = Array.isArray(val) ? val[0] : val
  gradientOffsetX.value = v as number
  generateGradientBackground()
}

const handleGradientOffsetYUpdate = (val: number | number[] | undefined) => {
  if (!val) return
  const v = Array.isArray(val) ? val[0] : val
  gradientOffsetY.value = v as number
  generateGradientBackground()
}

// Update recent grid cache (keep max length)
const updateGridColorRecentCache = debounce(
  function () {
    const maxLength = 10;
    if (gridColorRecent.value.length > maxLength) {
      gridColorRecent.value = gridColorRecent.value.slice(0, maxLength) as [string[]];
    }
  },
  300,
  { trailing: true }
);

// Change grid image strength
const changeGridStrength = (value: number | number[]) => {
  const v = Array.isArray(value) ? value[0] : value;
  gridStrengthRef.value = v as number;
  generateGridBackground();
};
// Change grid variance
const changeGridVariance = (value: number | number[]) => {
  const v = Array.isArray(value) ? value[0] : value;
  gridVarianceRef.value = v as number;
  generateGridBackground();
};
// Change grid size
const changeGridSize = (value: number | number[]) => {
  const v = Array.isArray(value) ? value[0] : value;
  gridSizeRef.value = v as number;
  generateGridBackground();
};

// Generate random grid values
const generateGridBackgroundRandom = () => {
  gridStrengthRef.value = Math.floor(getRandomNum(0, 1) * 100) / 100;
  gridVarianceRef.value = Math.floor(getRandomNum(0, 1) * 100) / 100;
  gridSizeRef.value = Math.floor(getRandomNum(0, 0.25) * 100) / 100;
  generateGridBackground();
};

// Generate grid with random colors
const generateGridBackgroundRandColor = () => {
  generateGridBackground("random");
};

// Show custom grid color dialog
const showGridColorSelf = () => {
  gridColorDialog.value = true;
};
// Hide custom grid color dialog
const hideGridColorSelf = () => {
  gridColorDialog.value = false;
};

// Save custom grid colors
const saveGridColorSelf = (colors: string[]) => {
  gridColorRecent.value.unshift(colors);
  updateGridColorRecentCache();
};

// Select grid colors
const changeGridColor = (colors: string[]) => {
  gridColorsRef.value = colors;
  generateGridBackground();
};

// Select grid color mode
const changeGridColorMode = (mode: "interpolateLinear" | "sparkle" | "shadows") => {
  gridColorMode.value = mode;
  generateGridBackground();
};

// Get grid color function
const getGridColorFunction = () => {
  if (gridColorMode.value === "interpolateLinear") {
    return trianglify.colorFunctions.interpolateLinear(gridStrengthRef.value);
  } else if (gridColorMode.value === "sparkle") {
    return trianglify.colorFunctions.sparkle(gridStrengthRef.value);
  } else if (gridColorMode.value === "shadows") {
    return trianglify.colorFunctions.shadows(gridStrengthRef.value);
  }
  return trianglify.colorFunctions.sparkle(gridStrengthRef.value);
};

// Generate grid image
const generateGridBackground = async (status?: string) => {
  if (!handleElement.value) return;
  const width = handleElement.value.width,
    height = handleElement.value.height;
  const gridColors = gridColorsRef.value && gridColorsRef.value.length > 0 && status !== "random" ? gridColorsRef.value : "random";

  const defaultOptions = {
    width,
    height,
    cellSize: gridSizeRef.value * width,
    variance: gridVarianceRef.value,
    seed: null,
    xColors: gridColors,
    yColors: "match",
    fill: true,
    palette: trianglify.utils.colorbrewer,
    colorSpace: "lab",
    colorFunction: getGridColorFunction(),
    strokeWidth: 0,
    points: null,
  };
  const trianglifier = trianglify(defaultOptions);
  const canvas = document.createElement('canvas')
  const canvasBackground = trianglifier.toCanvas(canvas, {});
  const dataURL = canvasBackground.toDataURL("image/svg");
  const source = await util.loadImage(dataURL);
  const elementPattern = new Pattern({ source, repeat: "repeat" });
  updateBackground({ fill: elementPattern, gaidImageURL: dataURL });
};
</script>

<style lang="scss" scoped>
// Minimal styles - using Tailwind/shadcn for most styling
</style>



