<template>
  <div data-onboarding="canvas-header" class="flex items-center justify-between w-full px-3 py-1.5 bg-white dark:bg-[hsl(0,0%,9%)] border-b border-gray-200 dark:border-gray-800 [&_button_svg]:text-gray-500 dark:[&_button_svg]:text-gray-400">
    <!-- Left handler (fixed) -->
    <div class="flex items-center gap-1">
      <TooltipProvider>
        <Tooltip>
          <TooltipTrigger as-child>
            <Button
              variant="ghost"
              size="sm"
              class="h-8 w-8 p-0"
              :class="{ 'opacity-50 cursor-not-allowed': !canUndo }"
              :disabled="!canUndo"
              @click="undo()"
            >
              <RotateCcw class="w-4 h-4" />
            </Button>
          </TooltipTrigger>
          <TooltipContent side="bottom" class="text-xs">
            <span>Undo</span>
          </TooltipContent>
        </Tooltip>
      </TooltipProvider>

      <TooltipProvider>
        <Tooltip>
          <TooltipTrigger as-child>
            <Button
              variant="ghost"
              size="sm"
              class="h-8 w-8 p-0"
              :class="{ 'opacity-50 cursor-not-allowed': !canRedo }"
              :disabled="!canRedo"
              @click="redo()"
            >
              <RotateCw class="w-4 h-4" />
            </Button>
          </TooltipTrigger>
          <TooltipContent side="bottom" class="text-xs">
            <span>Redo</span>
          </TooltipContent>
        </Tooltip>
      </TooltipProvider>
    </div>

    <!-- Center handler (right-click to customize) -->
    <ContextMenu>
      <ContextMenuTrigger as-child>
        <div class="flex flex-1 items-center justify-start gap-1 min-h-8 ml-1">
          <template v-for="(section, sectionIndex) in visibleSections" :key="section[0].id">
            <Separator orientation="vertical" class="h-6 mx-1" />
            <TooltipProvider v-for="item in section" :key="item.id">
              <Tooltip>
                <TooltipTrigger as-child>
                  <Button
                    variant="ghost"
                    size="sm"
                    class="h-8 w-8 p-0"
                    :class="{ 'bg-gray-200 dark:bg-gray-700': item.active?.() }"
                    :aria-pressed="item.active?.()"
                    :disabled="item.disabled?.()"
                    @click="item.run()"
                  >
                    <component :is="item.icon" class="w-4 h-4" />
                  </Button>
                </TooltipTrigger>
                <TooltipContent side="bottom" class="text-xs">
                  <span>{{ item.tooltip ?? item.label }}</span>
                </TooltipContent>
              </Tooltip>
            </TooltipProvider>
          </template>

          <input
            type="file"
            ref="fileInput"
            accept=".json"
            class="hidden"
            @change="handleImportJson"
          />
        </div>
      </ContextMenuTrigger>
      <ContextMenuContent class="w-52">
        <ContextMenuLabel class="text-xs dark:text-gray-400">Customize Toolbar</ContextMenuLabel>
        <ContextMenuSeparator />
        <ContextMenuCheckboxItem
          v-for="entry in customizeMenu"
          :key="entry.label"
          class="text-xs dark:text-gray-400"
          :model-value="entry.ids.every(isButtonShown)"
          @select.prevent
          @update:model-value="entry.ids.forEach(id => setButtonShown(id, $event))"
        >
          {{ entry.label }}
        </ContextMenuCheckboxItem>
        <ContextMenuSeparator />
        <ContextMenuItem class="text-xs dark:text-gray-400" @click="resetToolbar">Reset to Default</ContextMenuItem>
      </ContextMenuContent>
    </ContextMenu>

    <!-- Right handler (fixed) -->
    <div class="flex items-center gap-1">
      <TooltipProvider>
        <Tooltip>
          <TooltipTrigger as-child>
            <Button variant="ghost" size="sm" class="h-8 w-8 p-0" @click="scaleCanvas('-')">
              <Minus class="w-4 h-4" />
            </Button>
          </TooltipTrigger>
          <TooltipContent>
            <span>Zoom Out</span>
          </TooltipContent>
        </Tooltip>
      </TooltipProvider>

      <Popover>
        <PopoverTrigger as-child>
          <Button variant="ghost" size="sm" class="h-8 min-w-[56px] text-xs px-2 font-mono hover:bg-gray-100 dark:hover:bg-gray-800">
            {{ canvasZoom }}
          </Button>
        </PopoverTrigger>
        <PopoverContent class="w-36 p-1">
          <div class="grid grid-cols-2 gap-0.5">
            <Button
              v-for="item in canvasZoomPresets"
              :key="item"
              variant="ghost"
              size="sm"
              class="h-6 justify-center text-[10px] px-1"
              @click="applyCanvasPresetScale(item)"
            >
              {{ item }}%
            </Button>
          </div>
          <Separator class="my-1" />
          <Button
            variant="ghost"
            size="sm"
            class="h-6 w-full justify-center text-[10px] px-1"
            @click="resetCanvas()"
          >
            <Maximize class="w-3 h-3 mr-1" />
            Fit
          </Button>
        </PopoverContent>
      </Popover>

      <TooltipProvider>
        <Tooltip>
          <TooltipTrigger as-child>
            <Button variant="ghost" size="sm" class="h-8 w-8 p-0" @click="scaleCanvas('+')">
              <Plus class="w-4 h-4" />
            </Button>
          </TooltipTrigger>
          <TooltipContent>
            <span>Zoom In</span>
          </TooltipContent>
        </Tooltip>
      </TooltipProvider>

      <Separator orientation="vertical" class="h-6 ml-1 -mr-1" />
    </div>

    <!-- Presentation Mode Component -->
    <PresentationMode 
      v-model="isPresentationActive" 
      :start-index="templateIndex"
      @slide-change="handlePresentationSlideChange"
    />
  </div>
</template>

<script lang="ts" setup>
import { ref, computed, onMounted, onUnmounted, watch, type Component } from "vue";
import { useRouter } from 'vue-router'
import { ElementNames, AlignCommand, LayerCommand } from "@/types/elements";
import { storeToRefs } from "pinia";
import { Object as FabricObject } from "fabric";
import { useFabricStore, useMainStore, useSnapshotStore, useTemplatesStore } from "@/store";
import useCanvas from '@/views/Canvas/useCanvas'
import { toast } from '@/components/ui/toast/use-toast'
import useProjects from '@/hooks/useProjects'
import useHandleTool from '@/hooks/useHandleTool'
import useHistorySnapshot from '@/hooks/useHistorySnapshot'
import useCanvasScale from '@/hooks/useCanvasScale'
import { GUIDES_CHANGED_EVENT } from '@/hooks/useGuides'
import useHandleElement from '@/hooks/useHandleElement'
import useCanvasControls from '@/hooks/useCanvasControls'
import axios from 'axios'

const CF_WORKERS_API = import.meta.env.VITE_CF_WORKERS_API || 'https://stock-image-api.your-domain.workers.dev'

// components
import PresentationMode from '@/components/PresentationMode.vue'
// shadcn/ui components
import { Button } from '@/components/ui/button';
import { Separator } from '@/components/ui/separator';
import { 
  Tooltip, 
  TooltipContent, 
  TooltipProvider, 
  TooltipTrigger 
} from '@/components/ui/tooltip';
import { 
  Popover, 
  PopoverContent, 
  PopoverTrigger 
} from '@/components/ui/popover';
import {
  ContextMenu,
  ContextMenuCheckboxItem,
  ContextMenuContent,
  ContextMenuItem,
  ContextMenuLabel,
  ContextMenuSeparator,
  ContextMenuTrigger,
} from '@/components/ui/context-menu';

// Lucide icons
import { 
  RotateCcw, 
  RotateCw, 
  Square, 
  Ungroup, 
  Ruler, 
  Maximize,
  AlignStartVertical,
  AlignCenterVertical,
  AlignEndVertical,
  ArrowUp,
  ArrowDown,
  Plus, 
  Minus,
  Upload,
  Grid3x3,
  Crop,
  Hand,
  SquareDashed,
} from 'lucide-vue-next';

const router = useRouter()
const fabricStore = useFabricStore();
const mainStore = useMainStore();
const templatesStore = useTemplatesStore();
const { updateProject, getProject, generateAndSaveThumbnail } = useProjects()

const { alignElement, layerElement } = useHandleTool();
const { setCanvasScalePercentage, scaleCanvas, resetCanvas } = useCanvasScale();
const { combineElements, uncombineElements } = useHandleElement();
const { showClip, showSafe, isPanning, toggleBleedLine, toggleSafeLine, togglePan } = useCanvasControls();
const { zoom } = storeToRefs(fabricStore);
const { canvasObject } = storeToRefs(mainStore);
const { templateIndex, templates } = storeToRefs(templatesStore);

const scaleRef = ref();
const canvasZoom = computed(() => Math.round(zoom.value * 100) + "%");
const canvasZoomPresets = [400, 300, 200, 150, 100, 80, 75, 66, 50, 33, 25];
const isPresentationActive = ref(false);

// Save state. Edits are autosaved by the history store (store/modules/snapshot); this
// full save (with a fresh thumbnail) runs on Save, on leaving the editor and on close
const saveStatus = ref<'saved' | 'unsaved' | 'saving'>('saved')
const currentProjectId = ref<string | null>(null)
const currentProjectName = ref<string>('Untitled Project')
const isSaving = ref(false)

const { canUndo, canRedo } = storeToRefs(useSnapshotStore());

const { redo, undo } = useHistorySnapshot();

// Manual save — called from AppTitlebar (Save button / File → Save) or when
// the user navigates back to the Projects list via the sidebar Home button
const triggerManualSave = async () => {
  if (isSaving.value || !currentProjectId.value) return
  isSaving.value = true
  saveStatus.value = 'saving'
  try {
    const success = await updateProject(currentProjectId.value, {
      name: currentProjectName.value
    })
    if (success) {
      // Generate thumbnail now that canvas data is persisted
      // Await this before navigation so the Projects page cannot read the
      // previous thumbnail while the canvas is being unmounted.
      await generateAndSaveThumbnail(currentProjectId.value!)
      saveStatus.value = 'saved'
    }
  } catch (error) {
    console.error('Manual save failed:', error)
  } finally {
    isSaving.value = false
  }
}

// Expose so sibling components can call it
(window as any).__euclidSave = triggerManualSave

// Check if we're editing an existing project on mount
onMounted(() => {
  const query = router.currentRoute.value.query
  if (typeof query.project === 'string') {
    currentProjectId.value = query.project
    const project = getProject(query.project)
    if (project) {
      currentProjectName.value = project.name
      saveStatus.value = 'saved'
    }
  }
  // NOTE: New project creation (saveProject) has been moved to
  // CanvasCenter/index.vue onMounted, which runs AFTER the canvas is
  // initialized — avoiding the race condition that caused ALL new projects
  // to fail saving (CanvasHeader.onMounted fired when canvas was still null)
  
  // Mark as unsaved when the user edits (autosave, when on, writes the edit
  // shortly after; see store/modules/snapshot)
  const [canvas] = useCanvas()
  if (canvas) {
    canvas.on('object:modified', markUnsaved)
    canvas.on('object:added', markUnsaved)
    canvas.on('object:removed', markUnsaved)
    canvas.on(GUIDES_CHANGED_EVENT as any, markUnsaved)
  }
})

const markUnsaved = () => {
  if (currentProjectId.value) {
    saveStatus.value = 'unsaved'
  }
}

// Watch for project ID changes from CanvasCenter (which saves the new
// project after canvas init and updates the URL with the project ID)
watch(() => router.currentRoute.value.query.project, (newProjectId) => {
  if (typeof newProjectId === 'string' && newProjectId !== currentProjectId.value) {
    currentProjectId.value = newProjectId
    const project = getProject(newProjectId)
    currentProjectName.value = project?.name || 'Untitled Project'
    saveStatus.value = project ? 'saved' : 'unsaved'
  }
})

onUnmounted(() => {
  // Cleanup canvas event listeners (only ours: history and others listen too)
  const [canvas] = useCanvas()
  if (canvas) {
    canvas.off('object:modified', markUnsaved)
    canvas.off('object:added', markUnsaved)
    canvas.off('object:removed', markUnsaved)
    canvas.off(GUIDES_CHANGED_EVENT as any, markUnsaved)
  }
  // Clean up the global save handle
  delete (window as any).__euclidSave
})

const handleElement = computed(() => canvasObject.value as FabricObject);

// Fabric 6 reports capitalized types ('Path', 'ActiveSelection'), ElementNames are lowercase
const typeOf = (obj?: FabricObject) => obj?.type?.toLowerCase();

const canGroup = computed(() => {
  if (!handleElement.value) return false;
  return typeOf(handleElement.value) === ElementNames.ACTIVE;
});
const canUnGroup = computed(() => {
  if (!handleElement.value) return false;
  return typeOf(handleElement.value) === ElementNames.GROUP;
});

const hasSelection = computed(() => {
  return !!handleElement.value;
});

// Combine
const group = () => {
  if (!handleElement.value || typeOf(handleElement.value) !== ElementNames.ACTIVE) return;
  combineElements();
};

// Uncombine
const ungroup = () => {
  if (!handleElement.value || typeOf(handleElement.value) !== ElementNames.GROUP) return;
  uncombineElements();
};

// Toggle ruler visibility
const changeRuler = () => {
  const [ canvas ] = useCanvas();
  if (!canvas) return
  const ruler = (canvas as any).rulerInstance
  if (!ruler) return
  ruler.enabled = !ruler.enabled
};

// Toggle grid visibility (persisted so it survives reloads)
const changeGrid = () => {
  const [ canvas ] = useCanvas();
  if (!canvas) return
  const ruler = canvas.rulerInstance
  if (!ruler) return
  ruler.showGrid = !ruler.showGrid
  localStorage.setItem('showGrid', String(ruler.showGrid))
};

const fileInput = ref<HTMLInputElement | null>(null)

const triggerImport = () => {
  fileInput.value?.click()
}

const handleImportJson = (event: Event) => {
  const file = (event.target as HTMLInputElement).files?.[0]
  if (!file) return

  const reader = new FileReader()
  reader.onload = async (e) => {
    try {
      const json = JSON.parse(e.target?.result as string)
      const [canvas] = useCanvas()
      if (canvas) {
        // Process via server to fix CORS issues
        toast({ title: 'Processing', description: 'Converting resources to Base64...' })
        let processedJson = json
        try {
          const response = await axios.post(`${CF_WORKERS_API}/api/utils/import-json`, json)
          processedJson = response.data
          toast({ title: 'Success', description: 'JSON processed successfully' })
        } catch (serverError) {
          console.error('Server processing failed, falling back to local', serverError)
          toast({ title: 'Warning', description: 'Server processing failed. Some images might not load due to CORS.', variant: 'destructive' })
          
          // Fallback: Ensure crossOrigin is set to anonymous for all images in local JSON
          const ensureCrossOrigin = (obj: any) => {
            if (!obj || typeof obj !== 'object') return
            if (Array.isArray(obj)) {
              obj.forEach(ensureCrossOrigin)
              return
            }
            // Handle both lowercase 'image' and capitalized 'Image'
            if ((obj.type === 'image' || obj.type === 'Image') && obj.src && typeof obj.src === 'string' && obj.src.startsWith('http')) {
              obj.crossOrigin = 'anonymous'
            }
            Object.keys(obj).forEach(key => {
              if (typeof obj[key] === 'object') ensureCrossOrigin(obj[key])
            })
          }
          ensureCrossOrigin(processedJson)
        }

        await canvas.loadFromJSON(processedJson)
        canvas.renderAll()
        toast({ title: 'Success', description: 'JSON imported successfully' })
      }
    } catch (error) {
      console.error('Invalid JSON', error)
      toast({ title: 'Error', description: 'Invalid JSON file', variant: 'destructive' })
    }
    // Reset input
    if (fileInput.value) fileInput.value.value = ''
  }
  reader.readAsText(file)
}

const applyCanvasPresetScale = (value: number) => {
  setCanvasScalePercentage(value);
};

// Alignment functions
const alignLeft = () => {
  if (!handleElement.value) return;
  alignElement(AlignCommand.LEFT);
};

const alignCenter = () => {
  if (!handleElement.value) return;
  alignElement(AlignCommand.HORIZONTAL);
};

const alignRight = () => {
  if (!handleElement.value) return;
  alignElement(AlignCommand.RIGHT);
};

// Layer functions
const bringToFront = () => {
  if (!handleElement.value) return;
  layerElement(LayerCommand.TOP);
};

const sendToBack = () => {
  if (!handleElement.value) return;
  layerElement(LayerCommand.BOTTOM);
};

// Enter presentation mode
const enterPresentationMode = () => {
  templatesStore.syncCanvasToTemplate()
  isPresentationActive.value = true
};

// Handle slide change in presentation
const handlePresentationSlideChange = (index: number) => {
  if (index === templatesStore.templateIndex) return
  templatesStore.setTemplateIndex(index)
  // Keep the canvas on the page the index now points at
  templatesStore.renderTemplate()
};

// ---- Customizable toolbar (right-click the middle section) ----
interface ToolbarButton {
  id: string
  label: string
  tooltip?: string
  icon: Component
  /** Buttons sharing a section are rendered together, sections are separated by a divider */
  section: number
  /** Only affects the customize menu: buttons with the same category are listed in one submenu */
  category?: string
  run: () => void
  disabled?: () => boolean
  /** Toggle buttons are highlighted while this returns true */
  active?: () => boolean
  /** Contextual buttons only render when this returns true (still listed in the customize menu) */
  available?: () => boolean
}

const toolbarButtons: ToolbarButton[] = [
  { id: 'group', label: 'Group', category: 'Grouping', icon: Square, section: 0, run: group, available: () => canGroup.value },
  { id: 'ungroup', label: 'Ungroup', category: 'Grouping', icon: Ungroup, section: 0, run: ungroup, available: () => canUnGroup.value },
  { id: 'ruler', label: 'Toggle Ruler', icon: Ruler, section: 0, run: changeRuler },
  { id: 'grid', label: 'Toggle Grid', icon: Grid3x3, section: 0, run: changeGrid },
  { id: 'import', label: 'Import JSON', icon: Upload, section: 0, run: triggerImport },
  { id: 'fullscreen', label: 'Fullscreen Presentation', tooltip: 'Fullscreen Presentation (F5)', icon: Maximize, section: 0, run: enterPresentationMode },
  { id: 'alignLeft', label: 'Align Left', category: 'Alignment', icon: AlignStartVertical, section: 1, run: alignLeft, disabled: () => !hasSelection.value },
  { id: 'alignCenter', label: 'Align Center', category: 'Alignment', icon: AlignCenterVertical, section: 1, run: alignCenter, disabled: () => !hasSelection.value },
  { id: 'alignRight', label: 'Align Right', category: 'Alignment', icon: AlignEndVertical, section: 1, run: alignRight, disabled: () => !hasSelection.value },
  { id: 'bringToFront', label: 'Bring to Front', category: 'Layers', icon: ArrowUp, section: 2, run: bringToFront, disabled: () => !hasSelection.value },
  { id: 'sendToBack', label: 'Send to Back', category: 'Layers', icon: ArrowDown, section: 2, run: sendToBack, disabled: () => !hasSelection.value },
  // Same actions as the floating canvas controls, which can be hidden in Settings
  { id: 'bleedLine', label: 'Toggle Bleed Line', icon: Crop, section: 3, run: toggleBleedLine, active: () => showClip.value },
  { id: 'pan', label: 'Pan Canvas', icon: Hand, section: 3, run: togglePan, active: () => isPanning.value },
  { id: 'safeLine', label: 'Toggle Safe Line', icon: SquareDashed, section: 3, run: toggleSafeLine, active: () => showSafe.value },
]

// Entries for the customize menu: buttons sharing a category get one checkbox that toggles them all
const customizeMenu = (() => {
  const entries: { label: string; ids: string[] }[] = []
  for (const button of toolbarButtons) {
    const label = button.category ?? button.label
    const existing = button.category ? entries.find(entry => entry.label === label) : undefined
    if (existing) existing.ids.push(button.id)
    else entries.push({ label, ids: [button.id] })
  }
  return entries
})()

const HIDDEN_BUTTONS_KEY = 'headerHiddenButtons'
// Present once a saved layout accounts for the canvas control buttons
const CANVAS_CONTROLS_SEEN_KEY = 'headerCanvasControlsSeen'
const CANVAS_CONTROL_BUTTONS = ['bleedLine', 'pan', 'safeLine']
// Buttons hidden out of the box; users can show them from the right-click menu
const DEFAULT_HIDDEN_BUTTONS = ['grid', ...CANVAS_CONTROL_BUTTONS]

const saveHiddenButtons = (value: string[]) => {
  try {
    localStorage.setItem(HIDDEN_BUTTONS_KEY, JSON.stringify(value))
    localStorage.setItem(CANVAS_CONTROLS_SEEN_KEY, 'true')
  } catch { /* storage unavailable */ }
}

const loadHiddenButtons = (): string[] => {
  try {
    const stored = localStorage.getItem(HIDDEN_BUTTONS_KEY)
    if (stored === null) return [...DEFAULT_HIDDEN_BUTTONS]
    const parsed = JSON.parse(stored)
    if (!Array.isArray(parsed)) return [...DEFAULT_HIDDEN_BUTTONS]
    if (localStorage.getItem(CANVAS_CONTROLS_SEEN_KEY) !== null) return parsed
    // A layout saved before the canvas control buttons existed never chose to show them
    const migrated = [...new Set([...parsed, ...CANVAS_CONTROL_BUTTONS])]
    saveHiddenButtons(migrated)
    return migrated
  } catch {
    return [...DEFAULT_HIDDEN_BUTTONS]
  }
}
const hiddenButtons = ref<string[]>(loadHiddenButtons())

watch(hiddenButtons, saveHiddenButtons, { deep: true })

const isButtonShown = (id: string) => !hiddenButtons.value.includes(id)

const setButtonShown = (id: string, shown: boolean) => {
  hiddenButtons.value = shown
    ? hiddenButtons.value.filter(hidden => hidden !== id)
    : [...hiddenButtons.value, id]
}

const resetToolbar = () => {
  hiddenButtons.value = [...DEFAULT_HIDDEN_BUTTONS]
}

const visibleSections = computed(() => {
  const sections: ToolbarButton[][] = []
  for (const button of toolbarButtons) {
    if (!isButtonShown(button.id) || button.available?.() === false) continue
    ;(sections[button.section] ??= []).push(button)
  }
  return sections.filter(Boolean)
})
</script>

<style scoped>
/* Additional styling if needed */
</style>
