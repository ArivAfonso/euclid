<template>
  <div data-onboarding="right-panel" data-tip-scope class="prop-panel h-full flex flex-col justify-end">
    <div class="flex h-10 shrink-0 items-center justify-between w-full pl-2 pr-2 bg-white dark:bg-[hsl(0,0%,9%)] border-b border-prop-divider [&_button_svg]:text-gray-500 dark:[&_button_svg]:text-gray-400">
      <!-- Left: Quick actions -->
      <div class="flex items-center gap-x-1">
        <TooltipProvider>
          <Tooltip>
            <TooltipTrigger as-child>
              <Button
                variant="ghost"
                size="sm"
                class="h-8 w-8 p-0"
                :class="{ 'opacity-50 cursor-not-allowed': !hasSelection }"
                :disabled="!hasSelection"
                @click="handleExportElement"
              >
                <Download class="w-4 h-4" />
              </Button>
            </TooltipTrigger>
            <TooltipContent side="bottom" class="text-xs">Export Element</TooltipContent>
          </Tooltip>
        </TooltipProvider>

        <TooltipProvider>
          <Tooltip>
            <TooltipTrigger as-child>
              <Button
                variant="ghost"
                size="sm"
                class="h-8 w-8 p-0"
                :class="{ 'opacity-50 cursor-not-allowed': !hasSelection }"
                :disabled="!hasSelection"
                @click="handleDuplicate"
              >
                <Copy class="w-4 h-4" />
              </Button>
            </TooltipTrigger>
            <TooltipContent side="bottom" class="text-xs">Duplicate</TooltipContent>
          </Tooltip>
        </TooltipProvider>

        <TooltipProvider>
          <Tooltip>
            <TooltipTrigger as-child>
              <Button
                variant="ghost"
                size="sm"
                class="h-8 w-8 p-0"
                :class="{ 'opacity-50 cursor-not-allowed': !hasSelection }"
                :disabled="!hasSelection"
                @click="handleDelete"
              >
                <Trash2 class="w-4 h-4" />
              </Button>
            </TooltipTrigger>
            <TooltipContent side="bottom" class="text-xs">Delete</TooltipContent>
          </Tooltip>
        </TooltipProvider>
      </div>

      <Separator orientation="vertical" class="h-6 ml-2 mr-1" />

      <!-- Right: Share / Download -->
      <div class="flex gap-1.5 px-2">
        <TooltipProvider>
          <Tooltip>
            <TooltipTrigger as-child>
              <button type="button" :class="TEXT_BUTTON_CLASS" class="select-none cursor-not-allowed" disabled>Share</button>
            </TooltipTrigger>
            <TooltipContent side="bottom" class="text-xs">COMING SOON</TooltipContent>
          </Tooltip>
        </TooltipProvider>
        <Popover v-model:open="exportPopoverOpen">
          <PopoverTrigger as-child>
            <button type="button" :class="RED_BUTTON_CLASS" class="select-none">Download</button>
          </PopoverTrigger>
          <PropPopover title="Download" side="bottom" align="end" :side-offset="6" :width="308">
            <FileExport />
          </PropPopover>
        </Popover>
      </div>
    </div>
    <div class="flex-1 h-[calc(100%-40px)]">
      <div class="right-panel-scroll text-[11px] overflow-y-auto overflow-x-hidden h-full pb-6">
        <KeepAlive>
          <component :is="currentPanelComponent"></component>
        </KeepAlive>
      </div>
    </div>
  </div>
</template>
<script lang="ts" setup>
import { computed, ref, watch } from "vue";
import { RightStates, ElementNames } from "@/types/elements";
import { storeToRefs } from "pinia";
import { useMainStore } from "@/store/modules/main";
import { Button } from "@/components/ui/button";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { Separator } from "@/components/ui/separator";
import CanvasStylePanel from "./CanvasStylePanel/index.vue";
import ElemnetStylePanel from "./ElementStylePanel/index.vue";
import LayerStylePanel from "./LayerStylePanel/index.vue";
import FileExport from "@/components/FileExport/index.vue";
import { PropPopover, RED_BUTTON_CLASS, TEXT_BUTTON_CLASS, provideCompactPanel, provideLabelIcons } from "@/components/PropertyPanel";
import useHandleElement from "@/hooks/useHandleElement";
import useCanvas from "@/views/Canvas/useCanvas";
import useCanvasScale from "@/hooks/useCanvasScale";
import { Popover, PopoverTrigger } from "@/components/ui/popover";
import {
  Download,
  Copy,
  Trash2
} from "lucide-vue-next";
import { saveAs } from '@/platform/files'

const mainStore = useMainStore();
const { canvasObject, rightState } = storeToRefs(mainStore);
const exportPopoverOpen = ref(false)

const { duplicateElement, deleteElement } = useHandleElement();
const { resetCanvas } = useCanvasScale();

const hasSelection = computed(() => !!canvasObject.value);

// Shared editors (chart / formula settings) use their compact inline layout in here
provideCompactPanel();
provideLabelIcons();

// Its title hints (it is a data-tip-scope) are drawn by the editor's sidebar tooltip

const handleExportElement = async () => {
  const [canvas] = useCanvas()
  const activeObject = canvas.getActiveObject()
  if (!activeObject) return

  try {
    // Clone the object so we don't modify the original
    const cloned = await activeObject.clone()
    // Create an offscreen canvas sized to the object's bounding box
    const bounds = activeObject.getBoundingRect()
    const offscreenCanvas = document.createElement('canvas')
    const dpr = window.devicePixelRatio || 1
    offscreenCanvas.width = bounds.width * dpr
    offscreenCanvas.height = bounds.height * dpr

    // Use a StaticCanvas to render just this object
    const { StaticCanvas } = await import('fabric')
    const staticCanvas = new StaticCanvas(offscreenCanvas, {
      width: bounds.width,
      height: bounds.height,
      renderOnAddRemove: false,
    })
    staticCanvas.setZoom(dpr)

    // Position the cloned object at (0,0) relative to the static canvas
    cloned.set({
      left: bounds.width / 2,
      top: bounds.height / 2,
      originX: 'center',
      originY: 'center',
    })
    staticCanvas.add(cloned)
    staticCanvas.renderAll()

    const dataURL = staticCanvas.toDataURL({ format: 'png', multiplier: 1 })
    await saveAs(dataURL, `element-${Date.now()}.png`)

    staticCanvas.dispose()
  } catch (err) {
    console.error('Export element failed:', err)
  }
};
const handleCopy = () => { copyElement(); };
const handleCut = () => { cutElement(); };
const handlePaste = () => { pasteElement(); };
const handleDuplicate = () => { duplicateElement(); };
const handleDelete = () => {
  if (canvasObject.value) {
    deleteElement(canvasObject.value.id);
  }
};
const handleFitToScreen = () => { resetCanvas(); };

const canvasTabs = [
  { label: 'Canvas', value: RightStates.ELEMENT_CANVAS },
];
const styleTabs = [
  { label: 'Style', value: RightStates.ELEMENT_STYLE },
];

const setRightState = (value: RightStates) => {
  mainStore.setRightState(value);
};

const currentTabs = computed(() => {
  if (!canvasObject.value) return canvasTabs;
  if (canvasObject.value.type.toLowerCase() === ElementNames.REFERENCELINE) return canvasTabs;
  return styleTabs;
});

watch(currentTabs, () => {
  const currentTabsValue: RightStates[] = currentTabs.value.map(
    (tab) => tab.value
  );
  if (!currentTabsValue.includes(rightState.value)) {
    mainStore.setRightState(currentTabsValue[0]);
  }
});

const currentPanelComponent = computed(() => {
  const panelMap = {
    [RightStates.ELEMENT_CANVAS]: CanvasStylePanel,
    [RightStates.ELEMENT_STYLE]: ElemnetStylePanel,
    // Effects are edited in place now (the Effects section); an old effect page state shows the style panel
    [RightStates.ELEMENT_EFFECT]: ElemnetStylePanel,
    [RightStates.ELEMENT_LAYER]: LayerStylePanel,
  };
  return panelMap[rightState.value as RightStates.ELEMENT_STYLE];
});
</script>