<template>
  <div class="h-full flex flex-col" v-drop-image="{ url: 'UploadUrl', highlightStyle: { outline: '2px dashed #2563eb', outlineOffset: '-4px', backgroundColor: 'transparent' } }">
    <!-- Desktop app titlebar -->
    <AppTitlebar v-if="isDesktop" title="Euclid - Canvas Editor" context="editor" />
    
    <!-- Loading Spinner -->
    <CanvasLoadingSpinner :show="isLoading" message="Loading canvas editor..." />
    
    <!-- Save overlay -->
    <CanvasLoadingSpinner :show="mainStore.savingProject" message="Saving project..." />
    
    <div class="layout-content flex" :class="{ 'has-titlebar': isDesktop }">
      <CanvasLeft />
      <div class="layout-content-center bg-gray-100 dark:bg-[hsl(0,0%,8%)]">
        <CanvasHeader class="center-header relative flex py-[10px] text-[14px] select-none h-[39px]" />
        <CanvasCenter class="center-body" />
        <CanvasAffix v-if="showCanvasControls" class="center-affix"/>
      </div>
      <CanvasRight class="sidebar-panel layout-content-right h-full w-[280px] bg-white dark:bg-[hsl(0,0%,9%)] flex flex-col" />
      <CanvasDom class="absolute -z-[200] -left-[300px]" />
    </div>
    <BottomBar />

    <!-- Chart editor: opened from the Charts module, the chart panel, or by double-clicking a chart -->
    <ChartEditorDialog />
    <!-- Formula editor: opened from the Math button, the formula panel, or by double-clicking a formula -->
    <MathEditorDialog />
    <!-- Guides panel: opened from View → Manage Guides or the ruler corner -->
    <GuidesPanel />
    <!-- Print dialog: opened from File → Print or Ctrl+P (both off in the Tauri app, see usePrintDialog) -->
    <PrintDialog />
    <!-- Formatting toolbar over a text box while it is being edited -->
    <TextFormatToolbar />
    <!-- Quick actions above the selected element (Settings → Canvas → Show Bubble Menu) -->
    <BubbleMenu v-if="showBubbleMenu" />
    <!-- One tooltip for the title hints of both sidebars (their data-tip-scope parts) -->
    <SidebarTooltip :tip="sidebarTip" />

    <!-- First-run tour, part 2 (part 1 runs on the projects page) -->
    <OnboardingTour
      v-if="showEditorTour"
      part="editor"
      :steps="editorTourSteps"
      @end="showEditorTour = false"
    />
    
  </div>
</template>

<script lang="ts" setup>
import { ref, onMounted, onUnmounted, computed, watch } from 'vue'
import type { DriveStep } from 'driver.js'
import { useRouter } from 'vue-router'
import { isDesktop } from '@/platform/env'
import CanvasLeft from "./CanvasLeft/index.vue";
import CanvasHeader from "./CanvasHeader/index.vue";
import CanvasCenter from "./CanvasCenter/index.vue";
import CanvasRight from "./CanvasRight/index.vue";
import CanvasFooter from "./CanvasFooter/index.vue";
import CanvasAffix from "./CanvasAffix/index.vue";
import CanvasDom from "./CanvasDom/index.vue";
import BottomBar from "./BottomBar.vue";
import AppTitlebar from "@/components/AppTitlebar.vue";
import CanvasLoadingSpinner from "@/components/CanvasLoadingSpinner.vue";
import OnboardingTour from '@/components/OnboardingTour.vue'
import ChartEditorDialog from '@/components/ChartEditor/ChartEditorDialog.vue'
import MathEditorDialog from '@/components/MathEditor/MathEditorDialog.vue'
import GuidesPanel from '@/components/GuidesPanel.vue'
import PrintDialog from '@/components/PrintDialog/index.vue'
import TextFormatToolbar from '@/components/RichText/TextFormatToolbar.vue'
import BubbleMenu from '@/components/BubbleMenu/BubbleMenu.vue'
import { SidebarTooltip, useSidebarTooltip } from '@/components/PropertyPanel'
import { useRichTextSetup } from '@/hooks/useRichText'
import { useMainStore, useOnboardingStore } from '@/store'
import useCanvas from '@/views/Canvas/useCanvas'
import useCanvasControls from '@/hooks/useCanvasControls'
import useBubbleMenu from '@/hooks/useBubbleMenu'

const mainStore = useMainStore()
const onboardingStore = useOnboardingStore()
// Fields (page numbers, dates…), formatting shortcuts while typing
useRichTextSetup()
const router = useRouter()
const [canvas] = useCanvas()
const { showCanvasControls } = useCanvasControls()
const { showBubbleMenu } = useBubbleMenu()
const { tip: sidebarTip } = useSidebarTooltip()
const isLoading = ref(true)

// First-run tour, part 2. Buttons and styling come from OnboardingTour.
const showEditorTour = ref(false)
const allEditorTourSteps: DriveStep[] = [
  {
    element: '[data-onboarding="left-sidebar"]',
    popover: {
      title: 'Tool Panel',
      description: 'This sidebar contains all the essential tools — select elements, add text, images, shapes, templates, and more. Click any icon to open its panel.',
      side: 'right',
      align: 'center',
    },
  },
  {
    element: '[data-onboarding="canvas-header"]',
    popover: {
      title: 'Editing Toolbar',
      description: 'Here you\'ll find undo/redo, alignment tools, ruler toggles, zoom controls, import options, and presentation mode. Everything you need to edit your canvas.',
      side: 'bottom',
      align: 'center',
    },
  },
  {
    element: '[data-onboarding="canvas-area"]',
    popover: {
      title: 'The Canvas',
      description: 'This is your design workspace. Click to select objects, drag to move them, resize handles to adjust, and double-click text to edit. Right-click for more options.',
      side: 'top',
      align: 'center',
    },
  },
  {
    element: '[data-onboarding="right-panel"]',
    popover: {
      title: 'Properties Panel',
      description: 'When you select an object on the canvas, its properties appear here. Adjust size, position, colors, effects, and more. The panel adapts to whatever you select.',
      side: 'left',
      align: 'center',
    },
  },
  {
    element: '[data-onboarding="bottom-bar"]',
    popover: {
      title: 'Status Bar',
      description: 'Keep an eye on your cursor position, selected object info, zoom level, and canvas dimensions. All your project stats at a glance.',
      side: 'top',
      align: 'center',
    },
  },
  {
    element: '[data-onboarding="canvas-affix"]',
    popover: {
      title: 'Canvas Controls',
      description: 'Quick toggles for clip/crop lines, drag-to-pan mode, and safe area guides. These help you design with precision.',
      side: 'top',
      align: 'center',
    },
  },
  {
    popover: {
      title: 'You\'re All Set! 🎉',
      description: 'You now know the essentials! Start designing by adding elements from the left panel, editing them on the canvas, and adjusting properties on the right. Replay this tour any time from Help → Show Tour.',
      doneBtnText: 'Start Designing!',
    },
  },
]

// The canvas controls step has nothing to point at while the controls are hidden in Settings
const editorTourSteps = computed(() =>
  showCanvasControls.value
    ? allEditorTourSteps
    : allEditorTourSteps.filter((step) => step.element !== '[data-onboarding="canvas-affix"]'),
)

/** Lets the panels settle after the loading overlay fades, so the highlights land in the right place */
const TOUR_START_DELAY_MS = 400
let tourStartTimer: ReturnType<typeof setTimeout> | undefined

// Run part 2 once the editor has finished loading, if it's due
watch(
  isLoading,
  (loading) => {
    if (loading || showEditorTour.value || !onboardingStore.isTourDue('editor')) return
    clearTimeout(tourStartTimer)
    tourStartTimer = setTimeout(() => {
      if (onboardingStore.isTourDue('editor')) showEditorTour.value = true
    }, TOUR_START_DELAY_MS)
  },
)

onUnmounted(() => clearTimeout(tourStartTimer))

// Simulate loading - hide after canvas is ready
onMounted(() => {
  // Set a minimum loading time and wait for canvas to be ready
  const minLoadTime = 800;
  const startTime = Date.now();
  
  const checkCanvasReady = () => {
    const elapsed = Date.now() - startTime;
    const remainingTime = Math.max(0, minLoadTime - elapsed);
    
    setTimeout(() => {
      isLoading.value = false;
    }, remainingTime);
  };
  
  // Check if canvas is ready
  if (canvas) {
    checkCanvasReady();
  } else {
    // If canvas isn't ready yet, wait a bit longer
    setTimeout(checkCanvasReady, 200);
  }
})

</script>

<style lang="scss" scoped>
.layout-content {
  height: calc(100% - 20px - 0.5px);
  
  &.has-titlebar {
    height: calc(100% - 20px - 32px - 0.5px);
  }
}

.layout-content-center {
  width: calc(100% - 50px - 280px);
  display: flex;
  flex-direction: column;

  .center-body {
    flex: 1;
    min-height: 0;
  }
  .center-footer {
    border-top: 1px solid $borderColor;
    background-color: $lightGray;
  }
}
</style>
