<template>
  <PanelSection title="Background">
    <template #actions>
      <!-- Same gap as a field and its lock button in the Layout rows -->
      <div class="flex items-center gap-2">
        <FillTypeMenu :model-value="Number(background.fillType ?? 0)" @update:model-value="(type) => { background.fillType = type; changeBackgroundType(type) }" />
        <PropIconButton label="Apply to all pages" @click="changeAllBackgroud"><Layers /></PropIconButton>
      </div>
    </template>

    <!-- Solid color -->
    <PropRow v-if="background.fillType === 0" label="Color">
      <PropColor label="Background color" alpha :model-value="background.color || '#ffffff'" @update:model-value="(color) => updateBackground({ color, fill: color })" />
      <template #trailing><span class="w-6" /></template>
    </PropRow>

    <!-- Image -->
    <PropRow v-else-if="background.fillType === 1" label="Image">
      <FileInput class="shrink-0" @change="(files: FileList) => uploadBackgroundImage(files)">
        <button
          type="button"
          class="bg-checker flex h-6 w-9 items-center justify-center overflow-hidden rounded-[5px] bg-cover bg-center ring-1 ring-inset ring-black/10 hover:ring-prop-value/40 dark:ring-white/15"
          :style="background.imageURL ? { backgroundImage: `url(${background.imageURL})` } : {}"
          :aria-label="background.imageURL ? 'Replace background image' : 'Upload background image'"
          :title="background.imageURL ? 'Replace image' : 'Upload image'"
        >
          <ImagePlus v-if="!background.imageURL" class="h-3.5 w-3.5 text-prop-icon" />
        </button>
      </FileInput>
      <PropSelect
        aria-label="Image size"
        :model-value="background.imageSize"
        :options="IMAGE_SIZE_OPTIONS"
        @update:model-value="(value) => { background.imageSize = value as WorkSpaceElement['imageSize']; changeImageSize() }"
      />
      <template #trailing><span class="w-6" /></template>
    </PropRow>

    <!-- Gradient -->
    <template v-else-if="background.fillType === 2">
      <!-- Type and angle share one grid, so their gap lines up with the rows above -->
      <PropRow label="Type">
        <div class="grid min-w-0 flex-1 grid-cols-2 gap-2">
          <PropSelect
            aria-label="Gradient type"
            :model-value="background.gradientType"
            :options="GRADIENT_TYPE_OPTIONS"
            @update:model-value="(value) => withGradientHistory(() => changeGradientType(value as GradientKind))"
          />
          <PropNumber
            v-if="background.gradientType !== 'radial'"
            :icon="AngleIcon"
            title="Angle"
            suffix="°"
            :min="0"
            :max="360"
            :model-value="gradientAngleValue"
            @update:model-value="(value) => withGroupedGradientHistory(() => changeGradientAngle(value))"
          />
          <span v-else />
        </div>
        <template #trailing>
          <PropIconButton
            :label="gradientEditing ? 'Done editing on canvas' : 'Edit on canvas'"
            :active="gradientEditing"
            @click="gradientEditing = !gradientEditing"
          >
            <SquareDashedMousePointer />
          </PropIconButton>
        </template>
      </PropRow>

      <!-- The current preset as a dropdown; the grid of presets opens to the left -->
      <PropRow label="Presets">
        <Popover v-model:open="presetsOpen">
          <PopoverTrigger as-child>
            <button
              type="button"
              class="flex h-6 w-full min-w-0 items-center gap-2 rounded-[5px] border border-transparent bg-prop-box px-2 text-[11px] text-prop-select transition-colors hover:border-prop-border focus-visible:outline-none data-[state=open]:border-prop-border-strong"
              :aria-label="`Gradient preset: ${currentPreset.name}`"
            >
              <span class="h-3.5 w-3.5 shrink-0 rounded-[3px] ring-1 ring-inset ring-black/10 dark:ring-white/10" :style="{ background: gradientCss(currentPreset.colors, background.gradientType) }" />
              <span class="min-w-0 flex-1 truncate text-start">{{ currentPreset.name }}</span>
              <ChevronDown class="h-3 w-3 shrink-0 text-prop-icon" />
            </button>
          </PopoverTrigger>
          <!-- The same glass panel as the color settings, opening to the left of the sidebar -->
          <PropPopover title="Presets" :width="248">
            <div :class="POPOVER_SECTION_CLASS">
              <div class="grid max-h-[260px] grid-cols-6 gap-1.5 overflow-y-auto p-1">
                <button
                  v-for="item in GradientColorLibs"
                  :key="item.name"
                  type="button"
                  :title="item.name"
                  :aria-label="`Gradient ${item.name}`"
                  class="aspect-square rounded-[4px] ring-1 ring-inset ring-black/10 transition-transform hover:scale-110 focus-visible:outline-none dark:ring-white/10"
                  :class="background.gradientName === item.name && 'outline outline-[1.5px] outline-offset-1 outline-prop-value'"
                  :style="{ background: gradientCss(item.colors, background.gradientType) }"
                  @click.stop="withGradientHistory(() => { changeGradientName(item.name); presetsOpen = false })"
                />
              </div>
            </div>
          </PropPopover>
        </Popover>
        <template #trailing><span class="w-6" /></template>
      </PropRow>

      <!-- The "+" sits on the label line; the stops follow right below -->
      <PropRow label="Stops">
        <template #label-action>
          <PropIconButton
            :label="gradientStops().length >= MAX_GRADIENT_STOPS ? `At most ${MAX_GRADIENT_STOPS} colors` : 'Add color'"
            :disabled="gradientStops().length >= MAX_GRADIENT_STOPS"
            @click="withGradientHistory(() => addGradientStop())"
          >
            <Plus />
          </PropIconButton>
        </template>
      </PropRow>
      <PropRow v-for="(item, index) in gradientStops()" :key="index" indent>
        <PropColor
          :label="`Color stop ${index + 1}`"
          :model-value="item.color"
          @update:model-value="(color) => withGroupedGradientHistory(() => updateGradientStop(index, { color }))"
        />
        <PropNumber
          class="w-[54px] flex-none"
          title="Position"
          suffix="%"
          :min="0"
          :max="100"
          :precision="0"
          :model-value="Math.round(item.offset * 100)"
          @commit="(value) => withGradientHistory(() => changeGradientStopOffset(index, String(value)))"
        />
        <template #trailing>
          <PropIconButton
            label="Remove color"
            :disabled="gradientStops().length <= MIN_GRADIENT_STOPS"
            @click="withGradientHistory(() => removeGradientStop(index))"
          >
            <Minus />
          </PropIconButton>
        </template>
      </PropRow>

      <PropRow label="Opacity">
        <PropSlider
          :model-value="gradientOpacity"
          :min="0"
          :max="1"
          :step="0.01"
          :multiplier="100"
          suffix="%"
          @update:model-value="(value) => withGroupedGradientHistory(() => changeGradientOpacity(value))"
        />
        <template #trailing><span class="w-6" /></template>
      </PropRow>
    </template>

    <!-- Generated grid -->
    <GridFillControls
      v-else-if="background.fillType === 3"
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

    <GridFill
      v-model:visible="gridColorDialog"
      @close="hideGridColorSelf"
      @save="saveGridColorSelf"
    ></GridFill>
  </PanelSection>
</template>

<script lang="ts" setup>
import { ref, computed, watch, onMounted, onBeforeUnmount } from "vue";
import { useMainStore, useTemplatesStore } from "@/store";
import { storeToRefs } from "pinia";
import { debounce } from "lodash-es";
import { Pattern, Image, util } from "fabric";
import { Gradient } from "@/extension/gradient/Gradient";
import { GradientOverlay } from "@/app/fabricGradientOverlay";
import { GradientGeometry, GradientKind, defaultGeometry, gradientAngle, gradientOptions, setGradientAngle } from "@/utils/gradientGeometry";
import type { ColorStop } from "@/types/elements";
import {
  TransparentFill,
  BackgroundFillMode,
  BackgroundFillImageMode,
  BackgroundFillGridMode,
  BackgroundGradientModes,
} from "@/configs/background";
import { GridColorLibs } from "@/configs/colorGrid";
import { GradientColorLibs } from "@/configs/colorGradient";
import { WorkSpaceDrawType, propertiesToInclude } from "@/configs/canvas";
import { ImageElement, WorkSpaceElement } from "@/types/canvas";
import { getImageDataURL } from "@/utils/image";
import { getRandomNum } from "@/utils/common";
import trianglify from "@/plugins/trianglify/trianglify";
import useCanvas from "@/views/Canvas/useCanvas";
import GridFill from "./GridFill.vue";
import tinycolor from "tinycolor2";
import useHandleBackground from "@/hooks/useHandleBackground";
import useHistorySnapshot from "@/hooks/useHistorySnapshot";
import GridFillControls from "./GridFillControls.vue";
import FillTypeMenu from "./FillTypeMenu.vue";
import { PanelSection, PropRow, PropNumber, PropSlider, PropColor, PropSelect, PropIconButton, PropPopover, AngleIcon, POPOVER_SECTION_CLASS } from "@/components/PropertyPanel";
import { ImagePlus, Layers, Plus, Minus, SquareDashedMousePointer, ChevronDown } from 'lucide-vue-next';
import { Popover, PopoverTrigger } from "@/components/ui/popover";

const IMAGE_SIZE_OPTIONS = BackgroundFillImageMode.map((item) => ({ label: item.name, value: item.id }));
const GRADIENT_TYPE_OPTIONS = BackgroundGradientModes.map((item) => ({ label: item.name.replace(/\s*Gradient$/, ""), value: item.value }));

const templatesStore = useTemplatesStore();
const { setBackgroudImage } = useHandleBackground();
const { currentTemplate } = storeToRefs(templatesStore);

// Gradient opacity (follows the stored value, e.g. after undo)
const gradientOpacity = ref(1);
const changeGradientOpacity = (value: number) => {
  gradientOpacity.value = value;
  generateGradientBackground();
};

// Grid predefined parameters
const RECENT_GRIDS = "RECENT_GRIDS";
const gridColorRecent = ref<[string[]]>([[]]);
const isGridLibData = ref(true);
const gridColorMode = ref<"interpolateLinear" | "sparkle" | "shadows">(
  "sparkle"
);
const gridSizeRef = ref(0.15);
const gridColorsRef = ref<string[]>(GridColorLibs[0].color);
const gridStrengthRef = ref(0.5);
const gridVarianceRef = ref(0.5);
const gridColorDialog = ref(false);



// Load cached recent grids
onMounted(() => {
  const recentGridCache = localStorage.getItem(RECENT_GRIDS);
  if (recentGridCache) gridColorRecent.value = JSON.parse(recentGridCache);
});

const background = computed(() => {
  if (!currentTemplate.value) {
    return {
      fillType: 0,
      fill: TransparentFill,
      backgroundColor: "#fff",
    } as WorkSpaceElement;
  }
  if (!currentTemplate.value.workSpace) {
    return {
      fillType: 0,
      fill: TransparentFill,
      backgroundColor: "#fff",
    } as WorkSpaceElement;
  }
  return currentTemplate.value.workSpace;
});

// Hide background image
const removeBackgroundElement = () => {
  const [canvas] = useCanvas();
  canvas.set("backgroundImage", null);
  canvas.renderAll();
};

// Set background mode: solid, image, gradient, grid
const changeBackgroundType = (type: number) => {
  // Solid color
  if (type === 0) {
    const templateBackground: WorkSpaceElement = {
      ...background.value,
      fillType: type,
      fill: background.value.color || "#fff",
    };
    removeBackgroundElement();
    updateBackground(templateBackground);
  }
  // Image
  else if (type === 1) {
    const templateBackground: WorkSpaceElement = {
      ...background.value,
      fillType: type,
      fill: "#fff",
      imageURL: background.value.imageURL || "",
      imageSize: background.value.imageSize || "cover",
    };
    removeBackgroundElement();
    updateBackground(templateBackground);
    if (background.value.imageURL) {
      changeBackgroundImage(background.value.imageURL);
    }
  }
  // Grid
  else if (type === 3) {
    const templateBackground: WorkSpaceElement = {
      ...background.value,
      fillType: type,
      backgroundColor: TransparentFill,
      gaidImageURL: background.value.gaidImageURL || "",
    };
    updateBackground(templateBackground);
    generateGridBackground();
  }
  // Gradient
  else {
    const templateBackground: WorkSpaceElement = {
      ...background.value,
      fillType: 2,
      gradientType: background.value.gradientType || "linear",
      gradientColor:
        background.value.gradientColor || GradientColorLibs[0].colors,
      gradientName: background.value.gradientName || GradientColorLibs[0].name,
    };
    updateBackground(templateBackground);
    generateGradientBackground();
    gradientEditing.value = true;
  }
};

// Update background
const updateBackground = (props: Partial<WorkSpaceElement>) => {
  const [canvas] = useCanvas();
  const workSpaceDraw = canvas.getObjects().filter((item) => item.id === WorkSpaceDrawType)[0];
  if (!workSpaceDraw) return;
  workSpaceDraw.set({ ...props });
  if (props.fill instanceof Pattern) {
    props.fill = props.fill.toObject() as Pattern
  }
  templatesStore.updateWorkSpace({ workSpace: { ...background.value, ...props }});
  const workProps = workSpaceDraw.toObject(propertiesToInclude as any[]);
  templatesStore.updateElement({ id: workSpaceDraw.id, props: { ...workProps, ...props }});
  canvas.renderAll();
};

// Update uploaded background
const changeBackgroundImage = async (imageURL: string) => {
  if (background.value.imageSize === "repeat") {
    const backgroundImage = await util.loadImage(imageURL);
    const workSpacePattern = new Pattern({
      source: backgroundImage,
      repeat: "repeat",
    });
    updateBackground({ fill: workSpacePattern, imageURL });
  } else {
    setBackgroudImage(imageURL);
    updateBackground({ fill: TransparentFill, imageURL });
  }
};

// Upload background image
const uploadBackgroundImage = (files: FileList) => {
  const imageFile = files[0];
  if (!imageFile) return;
  getImageDataURL(imageFile).then((imageURL) => {
    changeBackgroundImage(imageURL);
  });
};

// Update background image
const changeImageSize = () => {
  if (!background.value.imageURL) return;
  changeBackgroundImage(background.value.imageURL);
};

// Update gradient name
const changeGradientName = (gradientName: string) => {
  const gradientColorLib = GradientColorLibs.filter(
    (item) => item.name === gradientName
  )[0];
  if (gradientColorLib) {
    // Copy the stops so editing them never changes the preset itself
    updateBackground({ gradientName, gradientColor: gradientColorLib.colors.map((stop) => ({ ...stop })) });
    generateGradientBackground();
    gradientEditing.value = true;
  }
};

// Update gradient type
const changeGradientType = (gradientType: GradientKind) => {
  updateBackground({ gradientType });
  generateGradientBackground();
  gradientEditing.value = true;
};

// CSS preview of a gradient (sidebar preset swatches)
/** The preset dropdown: open state, and the preset in use (the first one until a choice is made) */
const presetsOpen = ref(false);
const currentPreset = computed(
  () => GradientColorLibs.find((item) => item.name === background.value.gradientName) ?? GradientColorLibs[0],
);

const gradientCss = (stops: ColorStop[], type?: string) => {
  const list = stops.map((stop) => `${stop.color} ${stop.offset * 100}%`).join(", ");
  if (type === "radial") return `radial-gradient(circle, ${list})`;
  if (type === "conic") return `conic-gradient(${list})`;
  return `linear-gradient(90deg, ${list})`;
};

/* ── Colour stops ── */

const MIN_GRADIENT_STOPS = 2;
const MAX_GRADIENT_STOPS = 6;

const sortStops = (stops: ColorStop[]) => [...stops].sort((a, b) => a.offset - b.offset);

const setGradientStops = (stops: ColorStop[]) => generateGradientBackground(currentGeometry(), sortStops(stops));

const updateGradientStop = (index: number, props: Partial<ColorStop>) => {
  setGradientStops(gradientStops().map((stop, i) => (i === index ? { ...stop, ...props } : stop)));
};

const changeGradientStopOffset = (index: number, value: string) => {
  const percent = Number(value);
  if (!Number.isFinite(percent)) return;
  updateGradientStop(index, { offset: Math.min(100, Math.max(0, percent)) / 100 });
};

// Colour the gradient already has at an offset (0–1)
const colorAtOffset = (stops: ColorStop[], offset: number) => {
  const sorted = sortStops(stops);
  const after = sorted.findIndex((stop) => stop.offset >= offset);
  if (after <= 0) return sorted[after === 0 ? 0 : sorted.length - 1].color;
  const a = sorted[after - 1], b = sorted[after];
  const t = b.offset > a.offset ? (offset - a.offset) / (b.offset - a.offset) : 0;
  return tinycolor.mix(a.color, b.color, t * 100).toHexString();
};

/** Add a stop at `offset`, or in the middle of the widest gap; it takes the gradient's colour there. */
const addGradientStop = (offset?: number) => {
  const stops = sortStops(gradientStops());
  if (stops.length >= MAX_GRADIENT_STOPS) return;
  let at = offset;
  if (at === undefined) {
    let gap = -1;
    for (let i = 1; i < stops.length; i++) {
      if (stops[i].offset - stops[i - 1].offset > gap) {
        gap = stops[i].offset - stops[i - 1].offset;
        at = (stops[i].offset + stops[i - 1].offset) / 2;
      }
    }
  }
  at = Math.round((at ?? 0.5) * 100) / 100;
  setGradientStops([...stops, { color: colorAtOffset(stops, at), offset: at }]);
};

const removeGradientStop = (index: number) => {
  const stops = gradientStops();
  if (stops.length <= MIN_GRADIENT_STOPS) return;
  setGradientStops(stops.filter((_, i) => i !== index));
};

// The page rect the background fills
const getWorkSpaceDraw = () => {
  const [canvas] = useCanvas();
  return canvas.getObjects().find((item) => item.id === WorkSpaceDrawType);
};

const gradientKind = (): GradientKind => (background.value.gradientType as GradientKind) || "linear";

const gradientStops = (): ColorStop[] => background.value.gradientColor || GradientColorLibs[0].colors;

/** Handle positions of the current gradient type (kept per type, as fractions of the page). */
const currentGeometry = (): GradientGeometry | null => {
  const workSpaceDraw = getWorkSpaceDraw();
  if (!workSpaceDraw?.width || !workSpaceDraw?.height) return null;
  const kind = gradientKind();
  return background.value.gradientGeometry?.[kind]
    ?? defaultGeometry(kind, { width: workSpaceDraw.width, height: workSpaceDraw.height });
};

const buildGradient = (kind: GradientKind, geometry: GradientGeometry, stops: ColorStop[]) => {
  const workSpaceDraw = getWorkSpaceDraw()!;
  return new Gradient(gradientOptions(kind, geometry, { width: workSpaceDraw.width, height: workSpaceDraw.height }, stops));
};

// Generate gradient background
const generateGradientBackground = (geometry: GradientGeometry | null = currentGeometry(), stops: ColorStop[] = gradientStops()) => {
  if (!geometry) return;
  const kind = gradientKind();
  updateBackground({
    fill: buildGradient(kind, geometry, stops) as any,
    opacity: gradientOpacity.value,
    gradientColor: stops,
    gradientGeometry: { ...background.value.gradientGeometry, [kind]: geometry },
  });
  gradientOverlay?.refresh();
};

// Angle slider: turns the gradient's handles
const gradientAngleValue = computed(() => {
  // Recompute when the stored handles or the type change
  void background.value.gradientGeometry;
  void background.value.gradientType;
  const workSpaceDraw = getWorkSpaceDraw();
  const geometry = currentGeometry();
  if (!workSpaceDraw || !geometry) return 0;
  return gradientAngle(gradientKind(), geometry, { width: workSpaceDraw.width, height: workSpaceDraw.height });
});

const changeGradientAngle = (deg: number) => {
  const workSpaceDraw = getWorkSpaceDraw();
  const geometry = currentGeometry();
  if (!workSpaceDraw || !geometry) return;
  generateGradientBackground(setGradientAngle(gradientKind(), geometry, { width: workSpaceDraw.width, height: workSpaceDraw.height }, deg));
};

/* ── Undo history for gradient edits ── */

const { addHistorySnapshot } = useHistorySnapshot();

/** The page's gradient settings as plain data (the fill serialised). */
const gradientHistoryState = () => {
  const ws = background.value as WorkSpaceElement & { opacity?: number };
  const fill = ws.fill && typeof ws.fill === "object" && "toObject" in ws.fill ? (ws.fill as any).toObject() : ws.fill;
  return JSON.parse(JSON.stringify({
    fill,
    opacity: ws.opacity,
    gradientType: ws.gradientType,
    gradientName: ws.gradientName,
    gradientColor: ws.gradientColor,
    gradientGeometry: ws.gradientGeometry,
  }));
};

/** Record one undo step if the gradient differs from `before`. */
const recordGradientHistory = (before: Record<string, any>) => {
  const workSpaceDraw = getWorkSpaceDraw();
  const after = gradientHistoryState();
  if (!workSpaceDraw || JSON.stringify(before) === JSON.stringify(after)) return;
  addHistorySnapshot();
};

// Continuous edits (slider / colour picker drags) become one step once they pause
let groupedBefore: Record<string, any> | null = null;
const commitGroupedGradientHistory = debounce(() => {
  if (!groupedBefore) return;
  const before = groupedBefore;
  groupedBefore = null;
  recordGradientHistory(before);
}, 400);

/** A discrete gradient change: one undo step. */
const withGradientHistory = (change: () => void) => {
  // Close any open slider / picker step first so steps stay in order
  commitGroupedGradientHistory.flush();
  const before = gradientHistoryState();
  change();
  recordGradientHistory(before);
};

/** A step of a continuous gradient change: the whole burst becomes one undo step. */
const withGroupedGradientHistory = (change: () => void) => {
  if (!groupedBefore) groupedBefore = gradientHistoryState();
  change();
  commitGroupedGradientHistory();
};

watch(
  () => (background.value as WorkSpaceElement & { opacity?: number }).opacity,
  (opacity) => { if (background.value.fillType === 2 && typeof opacity === "number") gradientOpacity.value = opacity; },
  { immediate: true },
);
onBeforeUnmount(() => commitGroupedGradientHistory.flush());

// On-canvas gradient editing: entered from the sidebar or by double-clicking the page,
// left with Esc, a click off the controls, selecting an object or "Done"
const gradientEditing = ref(false);
let gradientOverlay: GradientOverlay | null = null;
const syncGradientOverlay = () => {
  const show = background.value.fillType === 2 && gradientEditing.value;
  if (show && !gradientOverlay) {
    const [canvas] = useCanvas();
    if (!canvas) return;
    gradientOverlay = new GradientOverlay(canvas, {
      getPage: getWorkSpaceDraw,
      getState: () => {
        const geometry = currentGeometry();
        return geometry ? { kind: gradientKind(), geometry, stops: gradientStops() } : null;
      },
      onChange: ({ kind, geometry, stops }, done) => {
        if (done) {
          // The store still holds the pre-drag gradient, so this records the whole drag as one step
          withGradientHistory(() => generateGradientBackground(geometry, stops));
          return;
        }
        // Live preview while dragging; the store is only updated on release
        getWorkSpaceDraw()?.set({ fill: buildGradient(kind, geometry, stops) as any });
      },
      onAddStop: (offset) => withGradientHistory(() => addGradientStop(offset)),
      onExit: () => { gradientEditing.value = false; },
    });
  } else if (!show && gradientOverlay) {
    gradientOverlay.dispose();
    gradientOverlay = null;
  }
};
watch([() => background.value.fillType, gradientEditing], syncGradientOverlay);
// Leaving gradient fill ends editing, so coming back doesn't reopen it unasked
watch(() => background.value.fillType, (type) => { if (type !== 2) gradientEditing.value = false; });

// Double-clicking the page (not an object) while it has a gradient starts editing
const onCanvasDoubleClick = (opt: { target?: { id?: string } }) => {
  if (background.value.fillType !== 2 || gradientEditing.value) return;
  if (opt.target && opt.target.id !== WorkSpaceDrawType) return;
  gradientEditing.value = true;
};
onMounted(() => {
  syncGradientOverlay();
  const [canvas] = useCanvas();
  canvas?.on("mouse:dblclick", onCanvasDoubleClick as any);
});
onBeforeUnmount(() => {
  const [canvas] = useCanvas();
  canvas?.off("mouse:dblclick", onCanvasDoubleClick as any);
  gradientOverlay?.dispose();
  gradientOverlay = null;
});

// Update recent grid cache (keep max length)
const updateGridColorRecentCache = debounce(
  function () {
    const maxLength = 10;
    if (gridColorRecent.value.length > maxLength) {
      gridColorRecent.value = gridColorRecent.value.slice(0, maxLength) as [
        string[]
      ];
    }
  },
  300,
  { trailing: true }
);

// Save recently added grid cache
watch(
  gridColorRecent,
  () => {
    const recentGridCache = JSON.stringify(gridColorRecent.value);
    localStorage.setItem(RECENT_GRIDS, recentGridCache);
  },
  { deep: true }
);

// Change grid image strength
const changeGridStrength = (value: number) => {
  gridStrengthRef.value = value;
  generateGridBackground();
};
// Change grid image variance
const changeGridVariance = (value: number) => {
  gridVarianceRef.value = value;
  generateGridBackground();
};
// Change grid image size
const changeGridSize = (value: number) => {
  gridSizeRef.value = value;
  generateGridBackground();
};

// Generate grid with random numeric parameters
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

// Select grid image colors
const changeGridColor = (colors: string[]) => {
  gridColorsRef.value = colors;
  generateGridBackground();
};

const changeGridColorMode = (
  mode: "interpolateLinear" | "sparkle" | "shadows"
) => {
  gridColorMode.value = mode;
  generateGridBackground();
};

// Get grid image color function/mode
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
  const [canvas] = useCanvas();
  const workSpaceDraw = canvas
    .getObjects()
    .filter((item) => item.id === WorkSpaceDrawType)[0];
  if (!workSpaceDraw || !workSpaceDraw.width) return;
  const gridColors =
    gridColorsRef.value && gridColorsRef.value.length > 0 && status !== "random"
      ? gridColorsRef.value
      : "random";
  const defaultOptions = {
    width: workSpaceDraw.width,
    height: workSpaceDraw.height,
    cellSize: gridSizeRef.value * workSpaceDraw.width,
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
  const canvasBackground = trianglifier.toSVG(undefined, undefined);
  const serialize = new XMLSerializer();
  const imageURL = `data:image/svg+xml;base64,${btoa(serialize.serializeToString(canvasBackground))}`;
  const backgroundImage = await Image.fromURL(imageURL, {crossOrigin: "anonymous"}, {
    left: workSpaceDraw.left,
    top: workSpaceDraw.top,
    angle: workSpaceDraw.angle,
    scaleX: workSpaceDraw.scaleX,
    scaleY: workSpaceDraw.scaleY,
    width: workSpaceDraw.width,
    height: workSpaceDraw.height,
  });
  canvas.set("backgroundImage", backgroundImage);
  templatesStore.setBackgroundImage(backgroundImage.toObject());
  updateBackground({ fill: TransparentFill, gaidImageURL: imageURL });
};

// Apply background to all pages
const changeAllBackgroud = () => {
  templatesStore.templates.forEach((item) => {
    item.workSpace = currentTemplate.value.workSpace;
    const currentWorkSpace = currentTemplate.value.objects.filter(
      (ele) => ele.id === WorkSpaceDrawType
    )[0];
    item.objects = item.objects.map((ele) =>
      ele.id === WorkSpaceDrawType ? currentWorkSpace : ele
    ) as any;
  });
};
</script>
