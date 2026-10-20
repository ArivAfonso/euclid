<template>
  <div class="space-y-2">
    <!-- Fill Type Selection -->
      <div class="flex items-center justify-between mb-1">
        <h3 class="text-xs font-bold text-foreground flex items-center gap-1.5 uppercase tracking-wide select-none">
          <div class="w-1.5 h-1.5 bg-red-600 rounded-sm"></div>
          Background
        </h3>
      </div>
      
      <div class="grid grid-cols-2 gap-2">
        <!-- Color picker on left for popover overflow -->
        <div class="space-y-1" v-if="background.fillType === 0">
          <Label class="text-[10px] text-muted-foreground flex items-center gap-1"><Palette class="h-2.5 w-2.5" />Color</Label>
          <Popover>
            <PopoverTrigger as-child>
              <Button variant="outline" class="h-7 px-2 w-full justify-start transition-all">
                <div class="flex items-center gap-2">
                  <div class="w-4 h-4 rounded border border-border" :style="{ backgroundColor: background.color || '#fff' }"></div>
                  <span class="text-xs font-mono">{{ toHex(background.color || '#fff') }}</span>
                </div>
              </Button>
            </PopoverTrigger>
            <PopoverContent class="w-[256px]" align="end">
              <ColorPicker
                :modelValue="background.color"
                @update:modelValue="(color: string) => updateBackground({color: color, fill: color})"
              />
            </PopoverContent>
          </Popover>
        </div>

        <div class="space-y-1" v-else-if="background.fillType === 1">
          <Label class="text-[10px] text-muted-foreground flex items-center gap-1"><Maximize class="h-2.5 w-2.5" />Size</Label>
          <Select v-model="background.imageSize" @update:model-value="changeImageSize">
            <SelectTrigger class="h-7 text-[11px] border border-input hover:bg-accent">
              <SelectValue placeholder="Select size" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem 
                v-for="item in BackgroundFillImageMode" 
                :key="item.id" 
                :value="item.id"
                class="text-xs py-1"
              >
                {{ item.name }}
              </SelectItem>
            </SelectContent>
          </Select>
        </div>

        <div class="space-y-1" v-else-if="background.fillType === 2">
          <Label class="text-[10px] text-muted-foreground flex items-center gap-1"><Paintbrush class="h-2.5 w-2.5" />Type</Label>
          <Select :model-value="background.gradientType" @update:model-value="(val) => val && withGradientHistory(() => changeGradientType(val as GradientKind))">
            <SelectTrigger class="h-7 text-[11px] border border-input hover:bg-accent">
              <SelectValue placeholder="Select type" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem 
                v-for="item in BackgroundGradientModes" 
                :key="item.id" 
                :value="item.value"
                class="text-xs py-1"
              >
                {{ item.name }}
              </SelectItem>
            </SelectContent>
          </Select>
        </div>

        <div class="space-y-1" v-else-if="background.fillType === 3">
          <Label class="text-[10px] text-muted-foreground flex items-center gap-1"><SlidersHorizontal class="h-2.5 w-2.5" />Mode</Label>
          <Select v-model="gridColorMode" @update:model-value="(val) => val && changeGridColorMode(val as 'interpolateLinear' | 'sparkle' | 'shadows')">
            <SelectTrigger class="h-7 text-[11px] border border-input hover:bg-accent">
              <SelectValue placeholder="Select mode" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem 
                v-for="item in BackgroundFillGridMode" 
                :key="item.id" 
                :value="item.value"
                class="text-xs py-1"
              >
                {{ item.name }}
              </SelectItem>
            </SelectContent>
          </Select>
        </div>

        <!-- Fallback empty left cell when no match -->
        <div v-else></div>

        <!-- Mode always on right -->
        <div class="space-y-1">
          <Label class="text-[10px] text-muted-foreground flex items-center gap-1"><SlidersHorizontal class="h-2.5 w-2.5" />Mode</Label>
          <Select v-model="background.fillType" @update:model-value="(val) => val !== undefined && changeBackgroundType(val as number)">
            <SelectTrigger class="h-7 text-[11px] border border-input hover:bg-accent">
              <SelectValue placeholder="Select mode" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem 
                v-for="item in BackgroundFillMode" 
                :key="item.id" 
                :value="item.id"
                class="text-xs py-1"
              >
                {{ item.name }}
              </SelectItem>
            </SelectContent>
          </Select>
        </div>
      </div>
    </div>

    <Separator />

    <!-- Image Fill -->
    <div v-if="background.fillType === 1">
      <FileInput @change="(files: FileList) => uploadBackgroundImage(files)">
        <div class="background-image">
          <div
            class="content"
            :style="{ backgroundImage: `url(${background.imageURL})` }"
          >
            <IconPlus />
          </div>
        </div>
      </FileInput>
    </div>

    <!-- Gradient Fill -->
    <div v-if="background.fillType === 2" class="space-y-2">
      <!-- On-canvas editing -->
      <div class="space-y-1">
        <Button
          :variant="gradientEditing ? 'secondary' : 'outline'"
          class="w-full h-7 text-[11px]"
          :class="gradientEditing && 'ring-1 ring-primary/40'"
          @click="gradientEditing = !gradientEditing"
        >
          <span class="flex items-center gap-1.5">
            <Check v-if="gradientEditing" class="h-3.5 w-3.5" />
            <SquareDashedMousePointer v-else class="h-3.5 w-3.5" />
            {{ gradientEditing ? 'Done' : 'Edit on canvas' }}
          </span>
        </Button>
        <p v-if="gradientEditing" class="text-[10px] leading-snug text-muted-foreground">
          Drag handles &amp; colors · <kbd class="font-mono">Shift</kbd> snaps 15° · double-click the line to add a color · <kbd class="font-mono">Esc</kbd> or click away to finish
        </p>
      </div>

      <!-- Presets -->
      <div class="space-y-1">
        <Label class="text-[10px] text-muted-foreground flex items-center gap-1"><SwatchBook class="h-2.5 w-2.5" />Presets</Label>
        <div class="grid grid-cols-8 gap-1 max-h-[76px] overflow-y-auto p-0.5 -m-0.5">
          <button
            v-for="item in GradientColorLibs"
            :key="item.name"
            :title="item.name"
            class="aspect-square rounded-[5px] ring-1 ring-inset ring-black/10 dark:ring-white/10 transition-transform hover:scale-110 focus-visible:outline-none"
            :class="background.gradientName === item.name && 'outline outline-2 outline-offset-1 outline-primary'"
            :style="{ background: gradientCss(item.colors, background.gradientType) }"
            @click.stop="withGradientHistory(() => changeGradientName(item.name))"
          />
        </div>
      </div>

      <!-- Opacity & angle -->
      <div class="space-y-2 border border-border/50 rounded-md p-2 bg-muted/20">
        <div class="space-y-1.5">
          <div class="flex items-center justify-between">
            <Label class="text-[10px] text-muted-foreground flex items-center gap-1"><Blend class="h-2.5 w-2.5" />Opacity</Label>
            <span class="text-[10px] text-muted-foreground font-mono">{{ Math.round(gradientOpacity * 100) }}%</span>
          </div>
          <Slider
            :min="0"
            :max="1"
            :step="0.01"
            :model-value="[gradientOpacity]"
            @update:model-value="(val) => { if(val?.[0] !== undefined) withGroupedGradientHistory(() => changeGradientOpacity(val[0])); }"
          />
        </div>
        <div class="space-y-1.5">
          <div class="flex items-center justify-between">
            <Label class="text-[10px] text-muted-foreground flex items-center gap-1"><RotateCw class="h-2.5 w-2.5" />Angle</Label>
            <span class="text-[10px] text-muted-foreground font-mono">{{ gradientAngleValue }}°</span>
          </div>
          <Slider
            :min="0"
            :max="360"
            :step="1"
            :model-value="[gradientAngleValue]"
            @update:model-value="(val) => { if(val?.[0] !== undefined) withGroupedGradientHistory(() => changeGradientAngle(val[0])); }"
          />
        </div>
      </div>

      <!-- Colour stops -->
      <div class="space-y-1.5 border border-border/50 rounded-md p-2 bg-muted/20">
        <div class="flex items-center justify-between">
          <Label class="text-[10px] text-muted-foreground flex items-center gap-1">
            <Palette class="h-2.5 w-2.5" />Colors
            <span class="font-mono text-muted-foreground/70">{{ gradientStops().length }}/{{ MAX_GRADIENT_STOPS }}</span>
          </Label>
          <Button
            variant="ghost"
            class="h-5 w-5 p-0 text-muted-foreground"
            :disabled="gradientStops().length >= MAX_GRADIENT_STOPS"
            title="Add color"
            @click="withGradientHistory(() => addGradientStop())"
          >
            <Plus class="h-3 w-3" />
          </Button>
        </div>

        <div
          v-for="(item, index) in gradientStops()"
          :key="index"
          class="flex items-center gap-1"
        >
          <Popover>
            <PopoverTrigger as-child>
              <Button variant="outline" class="h-6 flex-1 min-w-0 px-1.5 justify-start gap-1.5">
                <span class="w-3.5 h-3.5 shrink-0 rounded-[3px] ring-1 ring-inset ring-black/15" :style="{ backgroundColor: item.color || '#fff' }"></span>
                <span class="text-[10px] font-mono truncate">{{ toHex(item.color || '#fff').toUpperCase() }}</span>
              </Button>
            </PopoverTrigger>
            <PopoverContent class="w-[256px]" align="end">
              <ColorPicker
                :modelValue="item.color"
                @update:modelValue="(color: string) => withGroupedGradientHistory(() => updateGradientStop(index, { color }))"
              />
            </PopoverContent>
          </Popover>
          <div class="relative w-[52px] shrink-0">
            <Input
              type="number"
              class="h-6 pl-1.5 pr-4 text-[10px] font-mono [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none"
              :min="0"
              :max="100"
              :model-value="Math.round(item.offset * 100)"
              @change="(e: Event) => withGradientHistory(() => changeGradientStopOffset(index, (e.target as HTMLInputElement).value))"
            />
            <span class="absolute right-1.5 top-1/2 -translate-y-1/2 text-[10px] text-muted-foreground pointer-events-none">%</span>
          </div>
          <Button
            variant="ghost"
            class="h-6 w-6 p-0 shrink-0 text-muted-foreground hover:text-destructive"
            :disabled="gradientStops().length <= MIN_GRADIENT_STOPS"
            title="Remove color"
            @click="withGradientHistory(() => removeGradientStop(index))"
          >
            <Minus class="h-3 w-3" />
          </Button>
        </div>
      </div>
    </div>

    <!-- Grid Fill --><div v-if="background.fillType === 3" class="space-y-2">
      <div class="space-y-2 border border-border/50 rounded-md p-2.5 bg-muted/20">
        <div class="space-y-1.5">
          <div class="flex items-center justify-between">
            <Label class="text-[10px] text-muted-foreground">Strength</Label>
            <span class="text-[10px] text-muted-foreground font-mono">{{ gridStrengthRef.toFixed(2) }}</span>
          </div>
          <Slider
            :min="0"
            :max="1"
            :step="0.01"
            :model-value="[gridStrengthRef]"
            @update:model-value="(val) => val?.[0] !== undefined && changeGridStrength(val[0])"
          />
        </div>

        <div class="space-y-1.5">
          <div class="flex items-center justify-between">
            <Label class="text-[10px] text-muted-foreground">Variance</Label>
            <span class="text-[10px] text-muted-foreground font-mono">{{ gridVarianceRef.toFixed(2) }}</span>
          </div>
          <Slider
            :min="0"
            :max="1"
            :step="0.01"
            :model-value="[gridVarianceRef]"
            @update:model-value="(val) => val?.[0] !== undefined && changeGridVariance(val[0])"
          />
        </div>

        <div class="space-y-1.5">
          <div class="flex items-center justify-between">
            <Label class="text-[10px] text-muted-foreground">Size</Label>
            <span class="text-[10px] text-muted-foreground font-mono">{{ gridSizeRef.toFixed(2) }}</span>
          </div>
          <Slider
            :min="0.1"
            :max="0.25"
            :step="0.01"
            :model-value="[gridSizeRef]"
            @update:model-value="(val) => val?.[0] !== undefined && changeGridSize(val[0])"
          />
        </div>
      </div>

      <Button variant="outline" class="w-full h-7 text-[10px]" @click="generateGridBackgroundRandom">
        <IconShuffleOne class="w-3 h-3 mr-1" />
        Random
      </Button>

      <div class="flex gap-1">
        <Button
          :variant="isGridLibData ? 'secondary' : 'outline'"
          :class="['flex-1 text-[10px] h-6 px-2', isGridLibData ? 'ring-1 ring-primary/40 text-foreground' : 'text-muted-foreground']"
          @click="isGridLibData = true"
        >
          Color Select
        </Button>
        <Button
          :variant="!isGridLibData ? 'secondary' : 'outline'"
          :class="['flex-1 text-[10px] h-6 px-2', !isGridLibData ? 'ring-1 ring-primary/40 text-foreground' : 'text-muted-foreground']"
          @click="isGridLibData = false"
        >
          Customize
        </Button>
        <Button
          variant="outline"
          class="h-6 w-6 p-0 flex-shrink-0 text-muted-foreground"
          v-if="isGridLibData"
          @click="generateGridBackgroundRandColor"
          title="Random Colors"
        >
          <IconShuffleOne class="w-3 h-3" />
        </Button>
        <Button
          variant="outline"
          class="h-6 w-6 p-0 flex-shrink-0 text-muted-foreground"
          v-else
          @click="showGridColorSelf"
          title="Add Custom Colors"
        >
          <IconPlus class="w-3 h-3" />
        </Button>
      </div>
      <div class="mt-10" v-if="isGridLibData">
        <div
          class="row color-contianer"
          v-for="(item, index) in GridColorLibs"
          :key="index"
        >
          <div
            v-for="color in item.color"
            :key="color"
            class="color-box"
            :style="{ backgroundColor: color }"
            @click="changeGridColor(item.color)"
          ></div>
        </div>
      </div>
      <div class="mt-10" v-else>
        <div
          :class="[item.length > 0 ? 'row' : '', 'color-contianer']"
          v-for="(item, index) in gridColorRecent"
          :key="index"
        >
          <div
            v-for="color in item"
            :key="color"
            class="color-box"
            :style="{ backgroundColor: color }"
            @click="changeGridColor(item)"
          ></div>
        </div>
      </div>
    </div>

    <GridFill
      v-model:visible="gridColorDialog"
      @close="hideGridColorSelf"
      @save="saveGridColorSelf"
    ></GridFill>

    <Button 
      @click="changeAllBackgroud" 
      class="w-full h-7 text-[11px] font-semibold"
      variant="outline"
    >
      <span class="flex items-center gap-1.5">
        <Layers class="h-3.5 w-3.5" />
        Apply To All Pages
      </span>
    </Button>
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
import trianglify from "@/plugins/trianglify/trianglify";
import useCanvas from "@/views/Canvas/useCanvas";
import GridFill from "./GridFill.vue";
import tinycolor from "tinycolor2";
import useHandleBackground from "@/hooks/useHandleBackground";
import useHistorySnapshot from "@/hooks/useHistorySnapshot";
import { SnapshotType } from "@/types/history";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue, SelectGroup, SelectLabel } from "@/components/ui/select";
import SliderWithTicks from "@/components/ui/slider/SliderWithTicks.vue";
import { Separator } from "@/components/ui/separator";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import ColorPicker from "@/components/ColorPicker/index.vue";
import { toHex } from "@/utils/color";
import { Input } from "@/components/ui/input";
import { Palette, Paintbrush, Maximize, SlidersHorizontal, Blend, RotateCw, Layers, Plus, Minus, SwatchBook, Check, SquareDashedMousePointer } from 'lucide-vue-next';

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

/** Record one undo step from `before` to the current state (restored by the snapshot store's applyWorkSpace). */
const recordGradientHistory = (before: Record<string, any>) => {
  const workSpaceDraw = getWorkSpaceDraw();
  const after = gradientHistoryState();
  if (!workSpaceDraw || JSON.stringify(before) === JSON.stringify(after)) return;
  const [canvas] = useCanvas();
  addHistorySnapshot({
    type: SnapshotType.MODIFY,
    index: canvas.getObjects().indexOf(workSpaceDraw),
    target: { id: workSpaceDraw.id, workSpace: after } as any,
    transform: { original: { workSpace: before } } as any,
    tid: templatesStore.templateId,
  });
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

<style lang="scss" scoped>
.icon-btn {
  cursor: pointer;
}
.canvas-design-panel {
  user-select: none;
}
.row {
  width: 100%;
  display: flex;
  align-items: center;
  margin-bottom: 10px;
}
.title {
  margin-bottom: 10px;
}

.fixed-ratio {
  display: flex;
  flex-direction: column;
  justify-content: center;
}
.slider-name {
  display: flex;
  align-items: center;
}
.slider-num {
  display: flex;
  align-items: center;
  justify-content: center;
}
.mb-10 {
  margin-bottom: 10px;
}
.full-row {
  flex: 1;
  width: 100%;
}

.full-group {
  display: flex;
  flex: 1;
}

.full-ratio {
  display: flex;
  flex: 1;
}

.background-image {
  height: 0;
  padding-bottom: 56.25%;
  border: 1px dashed var(--el-border-color);
  border-radius: $borderRadius;
  position: relative;
  transition: all $transitionDelay;

  &:hover {
    border-color: var(--el-color-primary);
    color: var(--el-color-primary);
  }

  .content {
    @include absolute-0();

    display: flex;
    justify-content: center;
    align-items: center;
    background-position: center;
    background-size: contain;
    background-repeat: no-repeat;
    cursor: pointer;
  }
}

.theme-list {
  @include flex-grid-layout();
}
.theme-item {
  @include flex-grid-layout-children(2, 48%);

  padding-bottom: 30%;
  border-radius: $borderRadius;
  position: relative;
  cursor: pointer;

  .theme-item-content {
    @include absolute-0();

    display: flex;
    flex-direction: column;
    justify-content: center;
    padding: 8px;
    border: 1px solid $borderColor;
  }

  .text {
    font-size: 16px;
  }
  .colors {
    display: flex;
  }
  .color-block {
    margin-top: 8px;
    width: 12px;
    height: 12px;
    margin-right: 2px;
  }
  &:hover .btns {
    display: flex;
  }

  .btns {
    @include absolute-0();

    flex-direction: column;
    justify-content: center;
    align-items: center;
    display: none;
    background-color: rgba($color: #000, $alpha: 0.25);
  }
  .btn {
    width: 72px;
    padding: 5px 0;
    text-align: center;
    background-color: $themeColor;
    color: #fff;
    font-size: 12px;
    border-radius: $borderRadius;

    &:hover {
      background-color: #c42f19;
    }

    & + .btn {
      margin-top: 5px;
    }
  }
}
.slider {
  flex: 3;
}
.mt-10 {
  margin-top: 10px;
}
.color-group {
  display: flex;
  flex: 1 1;
}
.color-box {
  flex: 1 1;
  height: 25px;
}
.color-contianer:hover {
  box-shadow: 0 0 20px 2px rgb(0 0 0 / 40%);
  width: calc(100% - 5px) !important;
  cursor: pointer;
}

.config-strength {
  flex: 10;
}

.config-variance {
  flex: 10;
}
.config-size {
  flex: 10;
}
.gradient-box {
  display: flex;
  flex: 1;
}

.color-item {
  height: 42px;
  border: 1px solid transparent;
  border-color: #d9d9d9;
  border-radius: 5px;
  flex: 1;
  display: inline-block;
  cursor: pointer;
  margin: 0 2px;
  transition: transform 0.2s ease, box-shadow 0.2s ease;
}

.color-item:hover {
  border-color: $themeColor;
}

.color-non {
  display: none;
}
.color-select {
  width: 100%;
  height: 100%;
}

.common-slider {
  width: 90%;
  margin: 0 auto;
}
</style>


