<template>
  <div
    class="app-titlebar"
    :class="{ 'is-maximized': isMaximized, 'dark-mode': isDarkMode, 'has-traffic-lights': hasNativeWindowControls && !isFullscreen }"
    style="-webkit-app-region: drag"
    data-tauri-drag-region="deep"
  >
    <!-- Documentation Modal -->
    <DocumentationModal v-model:open="showDocModal" />

    <!-- System Info Modal -->
    <SystemInfoModal v-model:open="showSystemInfoModal" />

    <!-- Settings Modal -->
    <SettingsModal v-model:open="showSettingsModal" />

    <!-- Left: Menu Bar (on macOS the menus are in the system menu bar, see macMenuSections) -->
    <div class="titlebar-left">
      <div v-if="!hasNativeWindowControls" class="titlebar-menu" style="-webkit-app-region: no-drag" data-tauri-drag-region="false">
        <!-- File Menu -->
        <DropdownMenu>
          <DropdownMenuTrigger as-child>
            <button class="menu-button">File</button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="start" class="w-44">
            <template v-if="isEditor">
              <DropdownMenuItem @click="handleSaveAs" class="text-xs h-6 cursor-pointer my-1 text-muted-foreground">
                <span>Save As...</span>
                <span class="ml-auto text-[10px] text-muted-foreground">Ctrl+Shift+S</span>
              </DropdownMenuItem>
              <DropdownMenuItem @click="handleAutoSave" class="text-xs h-6 cursor-pointer my-1 text-muted-foreground">
                <span>Auto Save</span>
                <span class="ml-auto text-[10px] text-muted-foreground">{{ autoSaveEnabled ? 'On' : 'Off' }}</span>
              </DropdownMenuItem>
              <DropdownMenuSeparator class="my-0.5" />
              <DropdownMenuItem @click="handleImportPowerPoint" class="text-xs h-6 cursor-pointer my-1 text-muted-foreground">
                <span>Import PowerPoint...</span>
              </DropdownMenuItem>
              <DropdownMenuSeparator class="my-0.5" />
              <DropdownMenuItem @click="handleExport" class="text-xs h-6 cursor-pointer my-1 text-muted-foreground">
                <span>Export</span>
                <span class="ml-auto text-[10px] text-muted-foreground">Ctrl+E</span>
              </DropdownMenuItem>
              <DropdownMenuItem :disabled="!printingAvailable" @click="handlePrint" class="text-xs h-6 cursor-pointer my-1 text-muted-foreground">
                <span>Print</span>
                <span class="ml-auto text-[10px] text-muted-foreground">Ctrl+P</span>
              </DropdownMenuItem>
              <DropdownMenuSeparator class="my-0.5" />
            </template>
            <template v-else>
              <DropdownMenuItem @click="handleNewFile" class="text-xs h-6 cursor-pointer my-1 text-muted-foreground">
                <span>New Project</span>
                <span class="ml-auto text-[10px] text-muted-foreground">Ctrl+N</span>
              </DropdownMenuItem>
              <DropdownMenuSeparator class="my-0.5" />
            </template>
            <DropdownMenuItem @click="openSettings" class="text-xs h-6 cursor-pointer my-1 text-muted-foreground">
              <span>Settings</span>
              <span class="ml-auto text-[10px] text-muted-foreground">Ctrl+,</span>
            </DropdownMenuItem>
            <DropdownMenuSeparator class="my-0.5" />
            <DropdownMenuItem @click="closeWindow" class="text-xs h-6 cursor-pointer my-1 text-muted-foreground">
              <span>Exit</span>
              <span class="ml-auto text-[10px] text-muted-foreground">Alt+F4</span>
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>

        <!-- Edit Menu (editor only) -->
        <DropdownMenu v-if="isEditor">
          <DropdownMenuTrigger as-child>
            <button class="menu-button">Edit</button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="start" class="w-44">
            <DropdownMenuItem @click="handleUndo" :disabled="!canUndo" class="text-xs h-6 cursor-pointer my-1" :class="{ 'opacity-40 cursor-not-allowed': !canUndo, 'text-muted-foreground': true }">
              <span>Undo</span>
              <span class="ml-auto text-[10px] text-muted-foreground">Ctrl+Z</span>
            </DropdownMenuItem>
            <DropdownMenuItem @click="handleRedo" :disabled="!canRedo" class="text-xs h-6 cursor-pointer my-1" :class="{ 'opacity-40 cursor-not-allowed': !canRedo, 'text-muted-foreground': true }">
              <span>Redo</span>
              <span class="ml-auto text-[10px] text-muted-foreground">Ctrl+Y</span>
            </DropdownMenuItem>
            <DropdownMenuSeparator class="my-0.5" />
            <DropdownMenuItem @click="handleCut" class="text-xs h-6 cursor-pointer my-1 text-muted-foreground">
              <span>Cut</span>
              <span class="ml-auto text-[10px] text-muted-foreground">Ctrl+X</span>
            </DropdownMenuItem>
            <DropdownMenuItem @click="handleCopy" class="text-xs h-6 cursor-pointer my-1 text-muted-foreground">
              <span>Copy</span>
              <span class="ml-auto text-[10px] text-muted-foreground">Ctrl+C</span>
            </DropdownMenuItem>
            <DropdownMenuItem @click="handlePaste" class="text-xs h-6 cursor-pointer my-1 text-muted-foreground">
              <span>Paste</span>
              <span class="ml-auto text-[10px] text-muted-foreground">Ctrl+V</span>
            </DropdownMenuItem>
            <DropdownMenuItem @click="handleDuplicate" class="text-xs h-6 cursor-pointer my-1 text-muted-foreground">
              <span>Duplicate</span>
              <span class="ml-auto text-[10px] text-muted-foreground">Ctrl+D</span>
            </DropdownMenuItem>
            <DropdownMenuSeparator class="my-0.5" />
            <DropdownMenuItem @click="handleDelete" class="text-xs h-6 cursor-pointer my-1 text-muted-foreground">
              <span>Delete</span>
              <span class="ml-auto text-[10px] text-muted-foreground">Del</span>
            </DropdownMenuItem>
            <DropdownMenuSeparator class="my-0.5" />
            <DropdownMenuItem @click="handleLock" class="text-xs h-6 cursor-pointer my-1 text-muted-foreground">
              <span>Lock</span>
              <span class="ml-auto text-[10px] text-muted-foreground">Ctrl+L</span>
            </DropdownMenuItem>
            <DropdownMenuItem @click="handleUnlock" class="text-xs h-6 cursor-pointer my-1 text-muted-foreground">
              <span>Unlock</span>
            </DropdownMenuItem>
            <DropdownMenuSeparator class="my-0.5" />
            <DropdownMenuItem @click="handleGroup" class="text-xs h-6 cursor-pointer my-1 text-muted-foreground">
              <span>Group</span>
              <span class="ml-auto text-[10px] text-muted-foreground">Ctrl+G</span>
            </DropdownMenuItem>
            <DropdownMenuItem @click="handleUngroup" class="text-xs h-6 cursor-pointer my-1 text-muted-foreground">
              <span>Ungroup</span>
              <span class="ml-auto text-[10px] text-muted-foreground">Ctrl+Shift+G</span>
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>

        <!-- View Menu -->
        <DropdownMenu>
          <DropdownMenuTrigger as-child>
            <button class="menu-button">View</button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="start" class="w-44">
            <DropdownMenuItem @click="toggleFullscreen" class="text-xs h-6 cursor-pointer my-1 text-muted-foreground">
              <span>Toggle Fullscreen</span>
              <span class="ml-auto text-[10px] text-muted-foreground">F11</span>
            </DropdownMenuItem>
            <DropdownMenuItem v-if="isEditor" @click="handlePresentationMode" class="text-xs h-6 cursor-pointer my-1 text-muted-foreground">
              <span>Presentation Mode</span>
              <span class="ml-auto text-[10px] text-muted-foreground">F5</span>
            </DropdownMenuItem>
            <template v-if="isEditor">
              <DropdownMenuSeparator class="my-0.5" />
              <DropdownMenuItem @click="handleZoomIn" class="text-xs h-6 cursor-pointer my-1 text-muted-foreground">
                <span>Zoom In</span>
                <span class="ml-auto text-[10px] text-muted-foreground">Ctrl++</span>
              </DropdownMenuItem>
              <DropdownMenuItem @click="handleZoomOut" class="text-xs h-6 cursor-pointer my-1 text-muted-foreground">
                <span>Zoom Out</span>
                <span class="ml-auto text-[10px] text-muted-foreground">Ctrl+-</span>
              </DropdownMenuItem>
              <DropdownMenuItem @click="handleResetZoom" class="text-xs h-6 cursor-pointer my-1 text-muted-foreground">
                <span>Reset Zoom</span>
                <span class="ml-auto text-[10px] text-muted-foreground">Ctrl+0</span>
              </DropdownMenuItem>
              <DropdownMenuItem @click="handleFitToScreen" class="text-xs h-6 cursor-pointer my-1 text-muted-foreground">
                <span>Fit to Screen</span>
                <span class="ml-auto text-[10px] text-muted-foreground">Ctrl+1</span>
              </DropdownMenuItem>
              <DropdownMenuSeparator class="my-0.5" />
              <DropdownMenuItem @click="handleToggleRulers" class="text-xs h-6 cursor-pointer my-1 text-muted-foreground">
                <span>{{ showRulers ? 'Hide Rulers' : 'Show Rulers' }}</span>
                <span class="ml-auto text-[10px] text-muted-foreground">Ctrl+R</span>
              </DropdownMenuItem>
              <DropdownMenuItem @click="handleToggleGrid" class="text-xs h-6 cursor-pointer my-1 text-muted-foreground">
                <span>{{ showGrid ? 'Hide Grid' : 'Show Grid' }}</span>
                <span class="ml-auto text-[10px] text-muted-foreground">Ctrl+'</span>
              </DropdownMenuItem>
              <DropdownMenuItem @click="handleToggleGuides" class="text-xs h-6 cursor-pointer my-1 text-muted-foreground">
                <span>{{ showGuides ? 'Hide Guides' : 'Show Guides' }}</span>
                <span class="ml-auto text-[10px] text-muted-foreground">Ctrl+;</span>
              </DropdownMenuItem>
              <DropdownMenuItem @click="openGuidesPanel" class="text-xs h-6 cursor-pointer my-1 text-muted-foreground">
                <span>Manage Guides…</span>
              </DropdownMenuItem>
              <DropdownMenuItem @click="handleToggleSnap" class="text-xs h-6 cursor-pointer my-1 text-muted-foreground">
                <span>{{ snapToGrid ? 'Disable Snap' : 'Snap to Grid' }}</span>
                <span class="ml-auto text-[10px] text-muted-foreground">Ctrl+Shift+;</span>
              </DropdownMenuItem>
              <DropdownMenuSeparator class="my-0.5" />
              <DropdownMenuItem @click="handleRefreshView" class="text-xs h-6 cursor-pointer my-1 text-muted-foreground">
                <span>Refresh View</span>
                <span class="ml-auto text-[10px] text-muted-foreground">F5</span>
              </DropdownMenuItem>
            </template>
          </DropdownMenuContent>
        </DropdownMenu>

        <!-- Tools Menu (editor only) -->
        <DropdownMenu v-if="isEditor">
          <DropdownMenuTrigger as-child>
            <button class="menu-button">Tools</button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="start" class="w-44">
            <DropdownMenuItem @click="handleSelectTool('editor')" class="text-xs h-6 cursor-pointer my-1 text-muted-foreground">
              <span>Selection Tool</span>
              <span class="ml-auto text-[10px] text-muted-foreground">V</span>
            </DropdownMenuItem>
            <DropdownMenuItem @click="handleSelectTool('text')" class="text-xs h-6 cursor-pointer my-1 text-muted-foreground">
              <span>Text Tool</span>
              <span class="ml-auto text-[10px] text-muted-foreground">T</span>
            </DropdownMenuItem>
            <DropdownMenuSeparator class="my-0.5" />
            <DropdownMenuItem @click="handleCreateShape('rect')" class="text-xs h-6 cursor-pointer my-1 text-muted-foreground">
              <span>Rectangle Tool</span>
              <span class="ml-auto text-[10px] text-muted-foreground">M</span>
            </DropdownMenuItem>
            <DropdownMenuItem @click="handleCreateShape('ellipse')" class="text-xs h-6 cursor-pointer my-1 text-muted-foreground">
              <span>Ellipse Tool</span>
              <span class="ml-auto text-[10px] text-muted-foreground">L</span>
            </DropdownMenuItem>
            <DropdownMenuItem @click="handleCreateShape('line')" class="text-xs h-6 cursor-pointer my-1 text-muted-foreground">
              <span>Line Tool</span>
              <span class="ml-auto text-[10px] text-muted-foreground">\</span>
            </DropdownMenuItem>
            <DropdownMenuItem @click="handleCreateShape('triangle')" class="text-xs h-6 cursor-pointer my-1 text-muted-foreground">
              <span>Triangle Tool</span>
            </DropdownMenuItem>
            <DropdownMenuSeparator class="my-0.5" />
            <DropdownMenuItem @click="handleOpenAlignPanel" class="text-xs h-6 cursor-pointer my-1 text-muted-foreground">
              <span>Align Panel</span>
              <span class="ml-auto text-[10px] text-muted-foreground">Shift+F7</span>
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>

        <!-- Window Menu -->
        <DropdownMenu>
          <DropdownMenuTrigger as-child>
            <button class="menu-button">Window</button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="start" class="w-44">
            <DropdownMenuItem @click="minimizeWindow" class="text-xs h-6 cursor-pointer my-1 text-muted-foreground">
              <span>Minimize</span>
              <span class="ml-auto text-[10px] text-muted-foreground">Ctrl+M</span>
            </DropdownMenuItem>
            <DropdownMenuItem @click="toggleMaximize" class="text-xs h-6 cursor-pointer my-1 text-muted-foreground">
              <span>{{ isMaximized ? 'Restore' : 'Maximize' }}</span>
              <span class="ml-auto text-[10px] text-muted-foreground">Ctrl+Shift+M</span>
            </DropdownMenuItem>
            <DropdownMenuSeparator class="my-0.5" />
            <DropdownMenuItem @click="closeWindow" class="text-xs h-6 cursor-pointer my-1 text-muted-foreground">
              <span>Close Window</span>
              <span class="ml-auto text-[10px] text-muted-foreground">Ctrl+W</span>
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>

        <!-- Help Menu -->
        <DropdownMenu>
          <DropdownMenuTrigger as-child>
            <button class="menu-button">Help</button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="start" class="w-44">
            <DropdownMenuItem @click="showDocumentation" class="text-xs h-6 cursor-pointer my-1 text-muted-foreground">
              <span>Documentation</span>
            </DropdownMenuItem>
            <DropdownMenuItem @click="handleStartTour" class="text-xs h-6 cursor-pointer my-1 text-muted-foreground">
              <span>Show Tour</span>
              <span class="ml-auto text-[10px] text-muted-foreground">Get Started</span>
            </DropdownMenuItem>
            <DropdownMenuItem @click="handleKeyboardShortcuts" class="text-xs h-6 cursor-pointer my-1 text-muted-foreground">
              <span>Shortcuts</span>
              <span class="ml-auto text-[10px] text-muted-foreground">Ctrl+Shift+?</span>
            </DropdownMenuItem>
            <DropdownMenuSeparator class="my-0.5" />
            <DropdownMenuItem @click="handleReportBug" class="text-xs h-6 cursor-pointer my-1 text-muted-foreground">
              <span>Report Bug</span>
            </DropdownMenuItem>
            <DropdownMenuSeparator class="my-0.5" />
            <DropdownMenuItem @click="openDevTools" class="text-xs h-6 cursor-pointer my-1 text-muted-foreground">
              <span>Developer Tools</span>
              <span class="ml-auto text-[10px] text-muted-foreground">Ctrl+Shift+I</span>
            </DropdownMenuItem>
            <DropdownMenuSeparator class="my-0.5" />
            <DropdownMenuItem @click="handleAbout" class="text-xs h-6 cursor-pointer my-1 text-muted-foreground">
              <span>About Euclid</span>
            </DropdownMenuItem>
            <DropdownMenuItem @click="showSystemInfo" class="text-xs h-6 cursor-pointer my-1 text-muted-foreground">
              <span>System Info</span>
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
    </div>

    <!-- Center: Title -->
    <div class="titlebar-center">
      <template v-if="currentProjectName">
        <span class="titlebar-project">{{ currentProjectName }}</span>
        <span class="titlebar-separator">·</span>
      </template>
      <span class="titlebar-title">{{ title }}</span>
    </div>

    <!-- Right: theme toggle, plus window controls where the OS draws none (macOS keeps its traffic lights) -->
    <div class="titlebar-right" style="-webkit-app-region: no-drag" data-tauri-drag-region="false">
      <ThemeToggle />

      <template v-if="!hasNativeWindowControls">
        <button class="window-control" @click="minimizeWindow" title="Minimize">
          <MinusIcon class="h-4 w-4" />
        </button>

        <button class="window-control" @click="toggleMaximize" title="Maximize">
          <component :is="isMaximized ? MinimizeIcon : MaximizeIcon" class="h-3.5 w-3.5" />
        </button>

        <button class="window-control close-button" @click="closeWindow" title="Close">
          <XIcon class="h-4 w-4" />
        </button>
      </template>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, computed, onMounted, onBeforeUnmount, watch } from 'vue'
import { useRouter } from 'vue-router'
import { desktopWindow } from '@/platform/window'
import { hasNativeWindowControls } from '@/platform/env'
import { isAutosaveOn, setAutosave } from '@/utils/projectStorage'
import { setAppMenu, type AppMenu, type AppMenuEntry, type AppMenuSection } from '@/platform/appMenu'
import { openFile, saveAs } from '@/platform/files'
import { openExternal } from '@/platform/external'
import { getAppInfo } from '@/platform/appInfo'
import useProjects from '@/hooks/useProjects'
import { useMainStore, useTemplatesStore, useSnapshotStore, useOnboardingStore } from '@/store'
import { storeToRefs } from 'pinia'
import ThemeToggle from './ThemeToggle.vue'
import DocumentationModal from './DocumentationModal.vue'
import SystemInfoModal from './SystemInfoModal.vue'
import SettingsModal from './SettingsModal.vue'
import { importFromPPTX } from '@/utils/pptImport'
import { toast } from '@/components/ui/toast'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import {
  X as XIcon,
  Minimize2 as MinimizeIcon,
  Maximize2 as MaximizeIcon,
  Minus as MinusIcon,
} from '@lucide/vue'
import useCanvas from '@/views/Canvas/useCanvas'
import useCanvasScale from '@/hooks/useCanvasScale'
import useHandleElement from '@/hooks/useHandleElement'
import useHistorySnapshot from '@/hooks/useHistorySnapshot'
import useGuides from '@/hooks/useGuides'
import usePrintDialog from '@/hooks/usePrintDialog'
import { ElementNames } from '@/types/elements'
import { ActiveSelection, FabricObject, Rect, Ellipse, Line, Triangle } from 'fabric'
import { nanoid } from 'nanoid'
import { WorkSpaceCommonType } from '@/configs/canvas'

const props = defineProps<{
  title?: string
  /** Which page the titlebar is rendered on — controls which menus/items are shown */
  context?: 'editor' | 'projects' | 'home'
}>()

const isEditor = props.context === 'editor'

const router = useRouter()
const mainStore = useMainStore()
const onboardingStore = useOnboardingStore()
const snapshotStore = useSnapshotStore()
const { isDarkMode } = storeToRefs(mainStore)
const { canvasObject } = storeToRefs(mainStore)
const { canUndo, canRedo } = storeToRefs(snapshotStore)

const isMaximized = ref(false)
/** The traffic lights hide in macOS fullscreen, so the titlebar stops leaving room for them */
const isFullscreen = ref(false)
const showDocModal = ref(false)

const showSystemInfoModal = ref(false)
const showSettingsModal = ref(false)

// View toggle states (mirrors SettingsModal's localStorage keys)
const autoSaveEnabled = ref(isAutosaveOn())
const showGrid = ref(localStorage.getItem('showGrid') === 'true')
const showRulers = ref(localStorage.getItem('showRulers') !== 'false')
const { showGuides, snapToGrid, guidesPanelOpen, setShowGuides } = useGuides()
const { openPrintDialog, printingAvailable } = usePrintDialog()

// Lazy-initialized composables — only call when canvas is active
let _handleElement: ReturnType<typeof useHandleElement> | null = null
let _historySnapshot: ReturnType<typeof useHistorySnapshot> | null = null
let _canvasScale: ReturnType<typeof useCanvasScale> | null = null
let _projects: ReturnType<typeof useProjects> | null = null

const getHandleElement = () => {
  if (!_handleElement) _handleElement = useHandleElement()
  return _handleElement
}
const getHistorySnapshot = () => {
  if (!_historySnapshot) _historySnapshot = useHistorySnapshot()
  return _historySnapshot
}
const getCanvasScale = () => {
  if (!_canvasScale) _canvasScale = useCanvasScale()
  return _canvasScale
}
const getProjects = () => {
  if (!_projects) _projects = useProjects()
  return _projects
}

// Current project name — derived from the route (?project=id) so the
// titlebar shows which project is being edited alongside the app name.
const currentProjectName = computed(() => {
  const projectId = router.currentRoute.value.query.project
  if (typeof projectId !== 'string') return ''
  const project = getProjects().getProject(projectId)
  return project?.name || ''
})

// ─── Helpers ────────────────────────────────────────────────

const hasCanvas = (): boolean => {
  const [canvas] = useCanvas()
  return !!canvas
}

// ─── Window controls ────────────────────────────────────────

const minimizeWindow = () => desktopWindow.minimize()

const toggleMaximize = () => desktopWindow.toggleMaximize()

/** Saves the open project, if there is one, before the window closes */
const saveBeforeClose = async () => {
  const save = (window as any).__euclidSave
  if (!save) return
  mainStore.setSavingProject(true)
  try {
    await save()
  } finally {
    mainStore.setSavingProject(false)
  }
}

// Same path as the OS close button: saveBeforeClose runs first
const closeWindow = () => desktopWindow.requestClose()

const toggleFullscreen = () => desktopWindow.toggleFullscreen()

const openDevTools = () => desktopWindow.openDevtools()

// ─── File menu ──────────────────────────────────────────────

const handleNewFile = async () => {
  const router = (window as any).__vueRouter
  if (router) {
    if ((window as any).__euclidSave) {
      mainStore.setSavingProject(true)
      try {
        await (window as any).__euclidSave()
      } finally {
        mainStore.setSavingProject(false)
      }
    }
    await router.push('/projects')
  }
}

const handleSave = async () => {
  if ((window as any).__euclidSave) {
    try {
      await (window as any).__euclidSave()
      toast({ title: 'Saved', description: 'Project saved successfully.' })
    } catch {
      toast({ title: 'Save Failed', description: 'Could not save the project.', variant: 'destructive' })
    }
  } else {
    toast({ title: 'Nothing to Save', description: 'Open a project first to save.' })
  }
}

const handleSaveAs = () => {
  if (!hasCanvas()) {
    toast({ title: 'No Canvas', description: 'Open a project first.', variant: 'destructive' })
    return
  }
  const [canvas] = useCanvas()
  if (!canvas) return
  const jsonString = JSON.stringify(canvas.toJSON(), null, 2)
  saveAs(new Blob([jsonString], { type: 'application/json' }), 'euclid-project.json').catch((err) => {
    toast({ title: 'Save Failed', description: String(err), variant: 'destructive' })
  })
}

const handleAutoSave = () => {
  autoSaveEnabled.value = !autoSaveEnabled.value
  setAutosave(autoSaveEnabled.value)
  toast({
    title: autoSaveEnabled.value ? 'Auto Save Enabled' : 'Auto Save Disabled',
    description: autoSaveEnabled.value ? 'Every change is saved as you make it.' : 'Changes are saved when you close the project.',
  })
}

const handleImportPowerPoint = async () => {
  try {
    const file = await openFile({
      title: 'Import PowerPoint File',
      filters: [{ name: 'PowerPoint presentation', extensions: ['pptx'] }],
    })
    if (!file) return

    toast({ title: 'Importing', description: 'Converting PowerPoint file...' })

    const templates = await importFromPPTX(file.data)

    if (!templates || templates.length === 0) {
      toast({ title: 'Error', description: 'No slides could be imported.', variant: 'destructive' })
      return
    }

    const templatesStore = useTemplatesStore()
    await templatesStore.changeTemplate(templates)

    toast({
      title: 'Success',
      description: `Imported ${templates.length} slide(s) from PowerPoint.`,
    })
  } catch (err) {
    console.error('PPT import failed:', err)
    toast({ title: 'Import Failed', description: String(err), variant: 'destructive' })
  }
}

const handleExport = () => {
  if (!hasCanvas()) {
    toast({ title: 'No Canvas', description: 'Open a project first.', variant: 'destructive' })
    return
  }
  // Open the export panel via the right sidebar
  mainStore.setPoolType('editor')
}

const handlePrint = () => {
  // The print dialog lives in the editor; opening it elsewhere would leave it to pop up on the next visit
  if (!isEditor || !hasCanvas()) {
    toast({ title: 'No Canvas', description: 'Open a project first.', variant: 'destructive' })
    return
  }
  openPrintDialog()
}

// ─── Edit menu ──────────────────────────────────────────────

const handleUndo = () => {
  if (!canUndo.value) return
  getHistorySnapshot().undo()
}

const handleRedo = () => {
  if (!canRedo.value) return
  getHistorySnapshot().redo()
}

const handleCut = () => {
  if (!canvasObject.value) return
  getHandleElement().cutElement()
}

const handleCopy = () => {
  if (!canvasObject.value) return
  getHandleElement().copyElement()
}

const handlePaste = () => {
  if (!hasCanvas()) return
  getHandleElement().pasteElement()
}

const handleDuplicate = () => {
  if (!canvasObject.value) return
  getHandleElement().duplicateElement()
}

const handleSelectAll = () => {
  if (!hasCanvas()) return
  const [canvas] = useCanvas()
  if (!canvas) return
  const objects = canvas.getObjects().filter(
    (obj: any) => !WorkSpaceCommonType.includes(obj.id) && (obj as any).type !== ElementNames.REFERENCELINE
  )
  if (objects.length === 0) return
  canvas.discardActiveObject()
  if (objects.length === 1) {
    canvas.setActiveObject(objects[0] as FabricObject)
  } else {
    canvas.setActiveObject(new ActiveSelection(objects as FabricObject[], { canvas }))
  }
  canvas.renderAll()
}

const handleDeselect = () => {
  if (!hasCanvas()) return
  const [canvas] = useCanvas()
  if (!canvas) return
  // discardActiveObject fires selection:cleared which updates the store + renders.
  // No need to call setCanvasObject(undefined) or renderAll() — those cause a reactive loop.
  canvas.discardActiveObject()
}

const handleDelete = () => {
  if (!canvasObject.value) return
  const { deleteElement } = getHandleElement()
  const obj = canvasObject.value as any
  if (obj.type === ElementNames.ACTIVE && typeof obj.forEachObject === 'function') {
    obj.forEachObject((item: any) => deleteElement(item.id))
    return
  }
  deleteElement(obj.id)
}

const handleLock = () => {
  if (!canvasObject.value) return
  getHandleElement().lockElement(canvasObject.value.id, true)
}

const handleUnlock = () => {
  if (!canvasObject.value) return
  getHandleElement().lockElement(canvasObject.value.id, false)
}

const handleGroup = () => {
  if (!canvasObject.value) return
  getHandleElement().combineElements()
}

const handleUngroup = () => {
  if (!canvasObject.value) return
  getHandleElement().uncombineElements()
}

// ─── View menu ──────────────────────────────────────────────

const handleZoomIn = () => getCanvasScale().scaleCanvas('+')
const handleZoomOut = () => getCanvasScale().scaleCanvas('-')
const handleResetZoom = () => getCanvasScale().resetCanvas()
const handleFitToScreen = () => getCanvasScale().resetCanvas()

const handlePresentationMode = () => {
  if (!hasCanvas()) return
  window.dispatchEvent(new CustomEvent('start-presentation'))
}

const handleToggleRulers = () => {
  showRulers.value = !showRulers.value
  localStorage.setItem('showRulers', String(showRulers.value))
  const [canvas] = useCanvas()
  if (canvas && (canvas as any).rulerInstance) {
    (canvas as any).rulerInstance.enabled = showRulers.value
    canvas.renderAll()
  }
}

const handleToggleGrid = () => {
  showGrid.value = !showGrid.value
  localStorage.setItem('showGrid', String(showGrid.value))
  const [canvas] = useCanvas()
  if (canvas) {
    if (canvas.rulerInstance) canvas.rulerInstance.showGrid = showGrid.value
    canvas.renderAll()
  }
}

const handleToggleGuides = () => setShowGuides(!showGuides.value)

const handleToggleSnap = () => {
  snapToGrid.value = !snapToGrid.value
}

const openGuidesPanel = () => {
  guidesPanelOpen.value = true
}

const handleRefreshView = () => {
  const [canvas] = useCanvas()
  if (canvas) canvas.renderAll()
}

// ─── Tools menu ─────────────────────────────────────────────

const handleSelectTool = (tool: string) => {
  mainStore.setPoolType(tool as any)
}

const handleCreateShape = (shapeType: string) => {
  if (!hasCanvas()) {
    toast({ title: 'No Canvas', description: 'Open a project first.', variant: 'destructive' })
    return
  }
  const [canvas] = useCanvas()
  if (!canvas) return

  const center = canvas.getCenterPoint()
  const templatesStore = useTemplatesStore()

  let shape: FabricObject | null = null
  switch (shapeType) {
    case 'rect':
      shape = new Rect({
        width: 200, height: 150,
        fill: 'rgb(59, 130, 246)',
        left: center.x - 100, top: center.y - 75,
        id: nanoid(10),
      })
      break
    case 'ellipse':
      shape = new Ellipse({
        rx: 100, ry: 75,
        fill: 'rgb(59, 130, 246)',
        left: center.x, top: center.y,
        id: nanoid(10),
      })
      break
    case 'line':
      shape = new Line([50, 100, 250, 100], {
        stroke: 'rgb(59, 130, 246)',
        strokeWidth: 2,
        left: center.x - 100, top: center.y,
        id: nanoid(10),
      })
      break
    case 'triangle':
      shape = new Triangle({
        width: 150, height: 150,
        fill: 'rgb(59, 130, 246)',
        left: center.x - 75, top: center.y - 75,
        id: nanoid(10),
      })
      break
  }

  if (shape) {
    canvas.add(shape)
    canvas.setActiveObject(shape)
    templatesStore.addElement(shape)
    canvas.renderAll()
  }
}

const handleOpenAlignPanel = () => {
  mainStore.setPoolType('editor')
}

// ─── Help menu ──────────────────────────────────────────────

const showDocumentation = () => { showDocModal.value = true }
const showSystemInfo = () => { showSystemInfoModal.value = true }
const openSettings = () => { showSettingsModal.value = true }

const handleKeyboardShortcuts = () => {
  showDocModal.value = true
}

const handleReportBug = () => {
  openExternal('https://github.com/ArivAfonso/euclid/issues/new')
}

const handleAbout = async () => {
  const info = await getAppInfo().catch(() => undefined)
  const lines = [
    `Euclid Canvas Editor v${info?.appVersion ?? '0.2.0'}`,
    ...(info?.versions ?? []).map(([name, version]) => `${name}: ${version}`),
  ]
  toast({ title: 'About Euclid', description: lines.join('\n') })
}

// The tour starts on the projects page and continues in the editor
const handleStartTour = () => {
  onboardingStore.replayOnboarding()
  router.push('/projects')
}

// ─── macOS menu bar ─────────────────────────────────────────
//
// On macOS the menus above live in the system menu bar instead. Accelerators
// are only given where the page has no hotkey for the combo, or where its
// hotkey always calls preventDefault (WebKit offers ⌘-keys to the page first
// and passes them to the menu bar only if the page didn't take them), so a
// shortcut never runs twice. Single-key tool shortcuts get none: the menu bar
// would take those keys while typing.

/** Whether the focused element takes typing (Fabric's hidden textarea while editing text on the canvas included) */
const isTypingTarget = (element: Element | null = document.activeElement): boolean =>
  element instanceof HTMLInputElement || element instanceof HTMLTextAreaElement || (element instanceof HTMLElement && element.isContentEditable)

/** Edit → Select All: the focused text, else the text being edited on the canvas, else every canvas object */
const handleMenuSelectAll = () => {
  const [canvas] = useCanvas()
  const editing = canvas?.getActiveObject() as (FabricObject & { isEditing?: boolean; selectAll?: () => void }) | undefined
  if (editing?.isEditing && editing.selectAll) {
    editing.selectAll()
    canvas?.requestRenderAll()
    return
  }
  const element = document.activeElement
  if (element instanceof HTMLInputElement || element instanceof HTMLTextAreaElement) element.select()
  else if (isTypingTarget(element)) document.execCommand('selectAll')
  else if (isEditor) handleSelectAll()
}

const appVersion = ref<string>()

const macMenuSections = computed((): AppMenuSection[] => {
  const editorOnly = (...entries: AppMenuEntry[]) => (isEditor ? entries : [])
  return [
    {
      title: 'Euclid',
      items: [
        { about: { name: 'Euclid', version: appVersion.value } },
        'separator',
        { id: 'settings', symbol: 'gearshape', text: 'Settings…', accelerator: 'CmdOrCtrl+,', action: openSettings },
        'separator',
        { native: 'Services' },
        'separator',
        { native: 'Hide' },
        { native: 'HideOthers' },
        { native: 'ShowAll' },
        'separator',
        // Closes the window, so the project saves first (see macos_menu in lib.rs)
        { id: 'quit', symbol: 'power', text: 'Quit Euclid', accelerator: 'CmdOrCtrl+Q', action: closeWindow },
      ],
    },
    {
      title: 'File',
      items: isEditor
        ? [
            { id: 'save-as', symbol: 'square.and.arrow.down.on.square', text: 'Save As…', accelerator: 'CmdOrCtrl+Shift+S', action: handleSaveAs },
            { id: 'auto-save', symbol: 'clock.arrow.circlepath', text: 'Auto Save', checked: autoSaveEnabled.value, action: handleAutoSave },
            'separator',
            { id: 'import-pptx', symbol: 'square.and.arrow.down', text: 'Import PowerPoint…', action: handleImportPowerPoint },
            'separator',
            { id: 'export', symbol: 'square.and.arrow.up', text: 'Export…', accelerator: 'CmdOrCtrl+E', action: handleExport },
            // ⌘P: the page's hotkey always takes it
            { id: 'print', symbol: 'printer', text: 'Print…', accelerator: 'CmdOrCtrl+P', enabled: printingAvailable, action: handlePrint },
            'separator',
            { native: 'CloseWindow' },
          ]
        : [
            { id: 'new-project', symbol: 'doc.badge.plus', text: 'New Project', accelerator: 'CmdOrCtrl+N', action: handleNewFile },
            'separator',
            { native: 'CloseWindow' },
          ],
    },
    {
      title: 'Edit',
      items: [
        // Native, so text fields keep their own undo and clipboard; on the canvas
        // the page's ⌘Z/⌘C/⌘X hotkeys answer first, and canvas copy/cut/paste
        // from the menu go through onCanvasClipboard below
        { native: 'Undo' },
        { native: 'Redo' },
        'separator',
        { native: 'Cut' },
        { native: 'Copy' },
        { native: 'Paste' },
        { id: 'select-all', symbol: 'checkmark.rectangle', text: 'Select All', accelerator: 'CmdOrCtrl+A', action: handleMenuSelectAll },
        ...editorOnly(
          'separator',
          { id: 'duplicate', symbol: 'plus.square.on.square', text: 'Duplicate', action: handleDuplicate },
          { id: 'delete', symbol: 'trash', text: 'Delete', action: handleDelete },
          'separator',
          { id: 'lock', symbol: 'lock', text: 'Lock', accelerator: 'CmdOrCtrl+L', action: handleLock },
          { id: 'unlock', symbol: 'lock.open', text: 'Unlock', action: handleUnlock },
          'separator',
          { id: 'group', symbol: 'square.on.square.dashed', text: 'Group', accelerator: 'CmdOrCtrl+G', action: handleGroup },
          { id: 'ungroup', symbol: 'square.on.square.intersection.dashed', text: 'Ungroup', accelerator: 'CmdOrCtrl+Shift+G', action: handleUngroup },
        ),
      ],
    },
    {
      title: 'View',
      items: [
        ...editorOnly(
          { id: 'presentation', symbol: 'play.rectangle', text: 'Presentation Mode', action: handlePresentationMode },
          'separator',
          { id: 'zoom-in', symbol: 'plus.magnifyingglass', text: 'Zoom In', accelerator: 'CmdOrCtrl+=', action: handleZoomIn },
          { id: 'zoom-out', symbol: 'minus.magnifyingglass', text: 'Zoom Out', accelerator: 'CmdOrCtrl+-', action: handleZoomOut },
          { id: 'zoom-reset', symbol: '1.magnifyingglass', text: 'Reset Zoom', accelerator: 'CmdOrCtrl+0', action: handleResetZoom },
          { id: 'zoom-fit', symbol: 'arrow.up.left.and.arrow.down.right', text: 'Fit to Screen', accelerator: 'CmdOrCtrl+1', action: handleFitToScreen },
          'separator',
          { id: 'rulers', symbol: 'ruler', text: showRulers.value ? 'Hide Rulers' : 'Show Rulers', accelerator: 'CmdOrCtrl+R', action: handleToggleRulers },
          { id: 'grid', symbol: 'grid', text: showGrid.value ? 'Hide Grid' : 'Show Grid', accelerator: "CmdOrCtrl+'", action: handleToggleGrid },
          { id: 'guides', symbol: 'squareshape.split.3x3', text: showGuides.value ? 'Hide Guides' : 'Show Guides', accelerator: 'CmdOrCtrl+;', action: handleToggleGuides },
          { id: 'manage-guides', symbol: 'slider.horizontal.3', text: 'Manage Guides…', action: openGuidesPanel },
          { id: 'snap', symbol: 'square.grid.3x3.topleft.filled', text: 'Snap to Grid', checked: snapToGrid.value, accelerator: 'CmdOrCtrl+Shift+;', action: handleToggleSnap },
          'separator',
          { id: 'refresh', symbol: 'arrow.clockwise', text: 'Refresh View', action: handleRefreshView },
          'separator',
        ),
        { native: 'Fullscreen' },
      ],
    },
    ...(isEditor
      ? [
          {
            title: 'Tools',
            items: [
              { id: 'tool-select', symbol: 'cursorarrow', text: 'Selection Tool', action: () => handleSelectTool('editor') },
              { id: 'tool-text', symbol: 'textformat', text: 'Text Tool', action: () => handleSelectTool('text') },
              'separator',
              { id: 'tool-rect', symbol: 'rectangle', text: 'Rectangle', action: () => handleCreateShape('rect') },
              { id: 'tool-ellipse', symbol: 'circle', text: 'Ellipse', action: () => handleCreateShape('ellipse') },
              { id: 'tool-line', symbol: 'line.diagonal', text: 'Line', action: () => handleCreateShape('line') },
              { id: 'tool-triangle', symbol: 'triangle', text: 'Triangle', action: () => handleCreateShape('triangle') },
              'separator',
              { id: 'align-panel', symbol: 'align.horizontal.center', text: 'Align Panel', action: handleOpenAlignPanel },
            ] satisfies AppMenuEntry[],
          },
        ]
      : []),
    {
      title: 'Window',
      role: 'window',
      items: [{ native: 'Minimize' }, { native: 'Maximize' }, 'separator', { native: 'BringAllToFront' }],
    },
    {
      title: 'Help',
      role: 'help',
      items: [
        { id: 'documentation', symbol: 'book', text: 'Documentation', action: showDocumentation },
        { id: 'tour', symbol: 'signpost.right', text: 'Show Tour', action: handleStartTour },
        { id: 'shortcuts', symbol: 'keyboard', text: 'Keyboard Shortcuts', action: handleKeyboardShortcuts },
        'separator',
        { id: 'report-bug', symbol: 'ant', text: 'Report a Bug…', action: handleReportBug },
        { id: 'system-info', symbol: 'info.circle', text: 'System Info', action: showSystemInfo },
        // Devtools only open in debug builds (open_devtools in lib.rs)
        ...(import.meta.env.DEV
          ? (['separator', { id: 'devtools', symbol: 'hammer', text: 'Developer Tools', accelerator: 'CmdOrCtrl+Alt+I', action: openDevTools }] satisfies AppMenuEntry[])
          : []),
      ],
    },
  ]
})

/**
 * WebKit enables the menu bar's Cut, Copy and Paste only when there's text to
 * act on, or when the page cancels beforecut/beforecopy/beforepaste. With a
 * canvas selection and no text involved, enable them and act on the canvas
 * (paste is then handled by CanvasCenter's paste listener).
 */
const onCanvasClipboard = (event: Event) => {
  if (event.defaultPrevented || isTypingTarget() || window.getSelection()?.toString()) return
  switch (event.type) {
    case 'beforepaste':
      event.preventDefault()
      break
    case 'beforecopy':
    case 'beforecut':
      if (canvasObject.value) event.preventDefault()
      break
    case 'copy':
    case 'cut':
      if (!canvasObject.value) return
      event.preventDefault()
      if (event.type === 'copy') handleCopy()
      else handleCut()
      break
  }
}
const CLIPBOARD_EVENTS = ['beforecopy', 'beforecut', 'beforepaste', 'copy', 'cut']

let appMenu: AppMenu | undefined
let unmounted = false

async function installMacMenu() {
  appVersion.value = (await getAppInfo().catch(() => undefined))?.appVersion
  if (unmounted) return
  const menu = await setAppMenu(macMenuSections.value)
  if (unmounted) {
    menu?.close()
    return
  }
  appMenu = menu
  // Changes made while it was being built
  appMenu?.update(macMenuSections.value)
}

if (hasNativeWindowControls) {
  watch(macMenuSections, (sections) => {
    appMenu?.update(sections).catch((err) => console.warn('Could not update the menu bar:', err))
  })
}

// ─── Lifecycle ──────────────────────────────────────────────

let stopWatchingMaximized: (() => void) | undefined
let stopWatchingFullscreen: (() => void) | undefined
let stopSavingBeforeClose: (() => void) | undefined

onBeforeUnmount(() => {
  stopWatchingMaximized?.()
  stopWatchingFullscreen?.()
  stopSavingBeforeClose?.()
  unmounted = true
  appMenu?.close()
  if (hasNativeWindowControls && isEditor) {
    CLIPBOARD_EVENTS.forEach((type) => document.removeEventListener(type, onCanvasClipboard))
  }
})

onMounted(() => {
  stopWatchingMaximized = desktopWindow.onMaximizedChange((maximized) => {
    isMaximized.value = maximized
  })
  if (hasNativeWindowControls) {
    stopWatchingFullscreen = desktopWindow.onFullscreenChange((fullscreen) => {
      isFullscreen.value = fullscreen
    })
    installMacMenu().catch((err) => console.error('Could not set up the menu bar:', err))
    if (isEditor) CLIPBOARD_EVENTS.forEach((type) => document.addEventListener(type, onCanvasClipboard))
  }

  // Every close (this titlebar, the OS close button, Alt+F4) saves first
  stopSavingBeforeClose = desktopWindow.onCloseRequested(saveBeforeClose)

  autoSaveEnabled.value = isAutosaveOn()
  showGrid.value = localStorage.getItem('showGrid') === 'true'
  showRulers.value = localStorage.getItem('showRulers') !== 'false'
})
</script>

<style scoped>
.app-titlebar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  height: 32px;
  background-color: hsl(var(--background));
  border-bottom: 1px solid hsl(var(--border));
  color: hsl(var(--foreground));
  user-select: none;
  font-size: 12px;
  position: relative;
  z-index: 1000;
}

.app-titlebar.dark-mode {
  color: hsl(0, 0%, 65%);
}

.titlebar-left {
  display: flex;
  align-items: center;
  gap: 4px;
  padding-left: 8px;
  flex: 1;
  min-width: 0;
}

.titlebar-menu {
  display: flex;
  align-items: center;
  gap: 2px;
}

/* macOS: the native traffic lights sit over the left end (tauri.macos.conf.json trafficLightPosition) */
.app-titlebar.has-traffic-lights .titlebar-left {
  padding-left: 76px;
}

.app-titlebar.has-traffic-lights .titlebar-right {
  padding-right: 6px;
}

.menu-button {
  display: flex;
  align-items: center;
  padding: 4px 8px;
  height: 28px;
  background: transparent;
  border: none;
  color: hsl(var(--primary));
  font-size: 12px;
  cursor: pointer;
  border-radius: 4px;
  transition: background-color 0.15s ease;
}

.app-titlebar.dark-mode .menu-button {
  color: hsl(0, 0%, 65%);
}

.menu-button:hover {
  background-color: hsl(var(--accent));
}

.titlebar-center {
  position: absolute;
  left: 50%;
  transform: translateX(-50%);
  pointer-events: none;
}

.titlebar-title {
  font-size: 12px;
  color: hsl(var(--muted-foreground));
  font-weight: 400;
}

.app-titlebar.dark-mode .titlebar-title {
  color: hsl(0, 0%, 60%);
}

.titlebar-separator {
  margin: 0 6px;
  color: hsl(var(--muted-foreground));
  opacity: 0.6;
}

.titlebar-project {
  font-size: 12px;
  font-weight: 600;
  color: hsl(var(--foreground));
  max-width: 280px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  display: inline-block;
  vertical-align: bottom;
}

.app-titlebar.dark-mode .titlebar-project {
  color: hsl(0, 0%, 85%);
}

.titlebar-right {
  display: flex;
  align-items: center;
  gap: 0;
  height: 100%;
}

.window-control {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 46px;
  height: 32px;
  background: transparent;
  border: none;
  color: hsl(var(--foreground));
  cursor: pointer;
  transition: background-color 0.15s ease;
}

.app-titlebar.dark-mode .window-control {
  color: hsl(0, 0%, 65%);
}

.window-control:hover {
  background-color: hsl(var(--accent));
}

.window-control.close-button:hover {
  background-color: hsl(0, 100%, 50%);
  color: white;
}

/* Windows-specific styling */
@media (prefers-contrast: more) {
  .app-titlebar {
    border-bottom-width: 2px;
  }
}
</style>
