<template>
  <FloatingDialog
    :visible="guidesPanelOpen"
    title="Guides"
    :x="position.x"
    :y="position.y"
    width="296px"
    @close="guidesPanelOpen = false"
    @drag-start="startDrag"
  >
    <div class="-mx-2.5 -my-2.5 max-h-[72vh] space-y-3.5 overflow-y-auto px-2.5 py-2.5 text-xs">
      <!-- Target -->
      <div class="space-y-1">
        <div class="flex items-center justify-between gap-2">
          <div class="inline-flex rounded-md border border-input p-0.5">
            <button
              v-for="option in targetOptions"
              :key="option.value"
              type="button"
              class="rounded px-2.5 py-1 text-[11px] font-medium transition-colors"
              :class="target === option.value ? 'bg-accent text-foreground shadow-sm' : 'text-muted-foreground hover:text-foreground'"
              @click="target = option.value"
            >
              {{ option.label }}
            </button>
          </div>
          <span v-if="targetBounds" class="text-[11px] tabular-nums text-muted-foreground">{{ targetSizeLabel }}</span>
        </div>
        <p v-if="!targetBounds" class="text-[11px] text-muted-foreground">
          {{ target === 'selection' ? 'Select an element to place guides around it.' : 'No artboard on this page.' }}
        </p>
      </div>

      <!-- Divide -->
      <section>
        <h4 class="section-title">Divide</h4>
        <div class="grid grid-cols-3 gap-1.5">
          <button
            v-for="preset in DIVIDE_PRESETS"
            :key="preset.id"
            type="button"
            class="preset-button"
            :disabled="!targetBounds"
            @click="apply(preset.build)"
          >
            <svg viewBox="0 0 40 28" class="h-7 w-10" aria-hidden="true">
              <rect x="0.5" y="0.5" width="39" height="27" rx="1.5" class="fill-background stroke-border" />
              <line
                v-for="(line, index) in previewLines(preset.build)"
                :key="index"
                v-bind="line"
                class="stroke-red-500"
                stroke-width="1"
              />
            </svg>
            <span>{{ preset.label }}</span>
          </button>
        </div>
      </section>

      <!-- Margins and safe area -->
      <section class="space-y-2">
        <div>
          <h4 class="section-title">Margins <span class="normal-case tracking-normal">({{ unitLabel }})</span></h4>
          <div class="grid grid-cols-6 gap-1">
            <button
              v-for="value in marginPresets"
              :key="value"
              type="button"
              class="chip-button"
              :disabled="!targetBounds"
              @click="apply((bounds) => marginGuides(bounds, toPx(value)))"
            >
              {{ value }}
            </button>
          </div>
        </div>
        <div>
          <h4 class="section-title">Safe area</h4>
          <div class="grid grid-cols-4 gap-1">
            <button
              v-for="percent in SAFE_AREA_PRESETS"
              :key="percent"
              type="button"
              class="chip-button"
              :disabled="!targetBounds"
              @click="apply((bounds) => safeAreaGuides(bounds, percent))"
            >
              {{ percent }}%
            </button>
          </div>
        </div>
      </section>

      <!-- Columns and rows -->
      <section>
        <h4 class="section-title">Columns &amp; rows</h4>
        <div class="flex items-start gap-2.5">
          <svg viewBox="0 0 40 28" class="mt-0.5 h-[52px] w-[74px] shrink-0" aria-hidden="true">
            <rect x="0.5" y="0.5" width="39" height="27" rx="1.5" class="fill-background stroke-border" stroke-width="0.6" />
            <line
              v-for="(line, index) in previewLines(buildGrid)"
              :key="index"
              v-bind="line"
              class="stroke-red-500"
              stroke-width="0.6"
            />
          </svg>
          <div class="grid flex-1 grid-cols-2 gap-x-2 gap-y-1.5">
            <label v-for="field in gridFields" :key="field.key" class="space-y-0.5">
              <span class="block text-[10px] text-muted-foreground">{{ field.label }}</span>
              <Input
                v-model.number="grid[field.key]"
                type="number"
                :min="field.min"
                step="any"
                class="h-6 px-1.5 tabular-nums"
              />
            </label>
          </div>
        </div>
        <Button size="sm" variant="outline" class="mt-2 h-7 w-full text-xs" :disabled="!targetBounds" @click="apply(buildGrid)">
          Add column &amp; row guides
        </Button>
      </section>

      <!-- Edges -->
      <section>
        <h4 class="section-title">Edges</h4>
        <div class="grid grid-cols-2 gap-1.5">
          <button type="button" class="chip-button" :disabled="!targetBounds" @click="apply((bounds) => outlineGuides(bounds, false))">
            Edges
          </button>
          <button type="button" class="chip-button" :disabled="!targetBounds" @click="apply((bounds) => outlineGuides(bounds, true))">
            Edges + center
          </button>
        </div>
      </section>

      <!-- Guide list -->
      <section class="border-t border-border pt-3">
        <div class="mb-1.5 flex items-center justify-between">
          <h4 class="section-title !mb-0">
            Guides <span class="ml-1 tabular-nums normal-case tracking-normal">{{ rows.length }}</span>
          </h4>
          <div class="flex items-center gap-0.5">
            <button type="button" class="icon-button" :title="showGuides ? 'Hide guides (Ctrl+;)' : 'Show guides (Ctrl+;)'" @click="setShowGuides(!showGuides)">
              <Eye v-if="showGuides" class="h-3.5 w-3.5" />
              <EyeOff v-else class="h-3.5 w-3.5" />
            </button>
            <button type="button" class="icon-button" :title="lockGuides ? 'Unlock guides' : 'Lock guides'" @click="setLockGuides(!lockGuides)">
              <Lock v-if="lockGuides" class="h-3.5 w-3.5" />
              <LockOpen v-else class="h-3.5 w-3.5" />
            </button>
            <button type="button" class="icon-button" title="Remove all guides on this page" :disabled="!rows.length" @click="clearGuides">
              <Trash2 class="h-3.5 w-3.5" />
            </button>
          </div>
        </div>

        <div v-if="rows.length" class="max-h-44 space-y-1 overflow-y-auto pr-0.5">
          <div v-for="row in rows" :key="row.line.id" class="flex items-center gap-1.5">
            <span class="axis-badge" :title="row.axis === 'vertical' ? 'Vertical guide' : 'Horizontal guide'">
              {{ row.axis === 'vertical' ? 'X' : 'Y' }}
            </span>
            <Input
              :model-value="formatValue(row.position)"
              type="number"
              step="any"
              class="h-6 flex-1 px-1.5 tabular-nums"
              @change="onPositionChange(row, $event)"
              @keydown.enter="($event.target as HTMLInputElement).blur()"
            />
            <span class="w-5 text-[10px] text-muted-foreground">{{ unitLabel }}</span>
            <button type="button" class="icon-button" title="Remove guide" @click="removeGuide(row.line)">
              <X class="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
        <p v-else class="text-[11px] text-muted-foreground">
          No guides on this page. Drag one out of a ruler or use a preset above.
        </p>

        <div class="mt-2 flex items-center gap-1.5">
          <div class="inline-flex rounded-md border border-input p-0.5">
            <button
              v-for="axis in axisOptions"
              :key="axis.value"
              type="button"
              class="w-6 rounded py-0.5 text-[10px] font-semibold transition-colors"
              :class="newAxis === axis.value ? 'bg-accent text-foreground' : 'text-muted-foreground hover:text-foreground'"
              :title="axis.title"
              @click="newAxis = axis.value"
            >
              {{ axis.label }}
            </button>
          </div>
          <Input
            v-model.number="newPosition"
            type="number"
            step="any"
            class="h-6 flex-1 px-1.5 tabular-nums"
            @keydown.enter="addSingleGuide"
          />
          <span class="w-5 text-[10px] text-muted-foreground">{{ unitLabel }}</span>
          <button type="button" class="icon-button" title="Add guide" @click="addSingleGuide">
            <Plus class="h-3.5 w-3.5" />
          </button>
        </div>
      </section>

      <!-- Snapping -->
      <div class="flex items-center justify-between border-t border-border pt-2.5">
        <div>
          <Label class="text-xs font-medium">Snap to guides</Label>
          <p class="text-[10px] text-muted-foreground">Edges and centers snap while moving</p>
        </div>
        <Switch :checked="snapToGuides" :class="SMALL_SWITCH_CLASS" @update:checked="setSnapToGuides" />
      </div>
    </div>
  </FloatingDialog>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, reactive, ref, shallowRef, watch } from 'vue'
import { storeToRefs } from 'pinia'
import { Eye, EyeOff, Lock, LockOpen, Plus, Trash2, X } from '@lucide/vue'
import FloatingDialog from '@/components/ui/floating-dialog/FloatingDialog.vue'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Switch } from '@/components/ui/switch'
import { SMALL_SWITCH_CLASS } from '@/components/PropertyPanel'
import { toast } from '@/components/ui/toast'
import { useMainStore } from '@/store'
import { DesignUnitMode } from '@/configs/background'
import useCanvas from '@/views/Canvas/useCanvas'
import useGuides, { GUIDES_CHANGED_EVENT, type GuideRow, type GuideTarget } from '@/hooks/useGuides'
import { UnitMode, px2unit, unit2px } from '@/utils/image'
import {
  DIVIDE_PRESETS,
  MARGIN_PRESETS,
  SAFE_AREA_PRESETS,
  gridGuides,
  marginGuides,
  outlineGuides,
  safeAreaGuides,
  type GridGuideOptions,
  type GuideAxis,
  type GuideBounds,
  type GuideSpec,
} from '@/utils/guidePresets'

const PANEL_WIDTH = 296
// Bounds used for previews when there is no target
const FALLBACK_BOUNDS: GuideBounds = { left: 0, top: 0, width: 400, height: 280 }

const {
  guidesPanelOpen,
  showGuides,
  lockGuides,
  snapToGuides,
  getTargetBounds,
  listGuides,
  setShowGuides,
  setLockGuides,
  addGuides,
  moveGuide,
  removeGuide,
  clearGuides,
} = useGuides()

const mainStore = useMainStore()
const { unitMode, canvasObject } = storeToRefs(mainStore)

const targetOptions: { value: GuideTarget; label: string }[] = [
  { value: 'artboard', label: 'Artboard' },
  { value: 'selection', label: 'Selection' },
]
const axisOptions: { value: GuideAxis; label: string; title: string }[] = [
  { value: 'vertical', label: 'X', title: 'Vertical guide at an x position' },
  { value: 'horizontal', label: 'Y', title: 'Horizontal guide at a y position' },
]
const gridFields: { key: keyof GridGuideOptions; label: string; min: number }[] = [
  { key: 'columns', label: 'Columns', min: 1 },
  { key: 'rows', label: 'Rows', min: 1 },
  { key: 'gutter', label: 'Gutter', min: 0 },
  { key: 'margin', label: 'Margin', min: 0 },
]

const target = ref<GuideTarget>('artboard')
const rows = shallowRef<GuideRow[]>([])
// Bumped by canvas events so values read from the canvas are recomputed
const canvasVersion = ref(0)
const grid = reactive<GridGuideOptions>({ columns: 3, rows: 1, gutter: 0, margin: 0 })
const newAxis = ref<GuideAxis>('vertical')
const newPosition = ref<number | string>(0)

// ─── Units ───────────────────────────────────────────────────

const unitName = computed(() => DesignUnitMode.find((unit) => unit.id === unitMode.value)?.name ?? 'px')
const unitLabel = computed(() => (unitName.value === 'inch' ? 'in' : unitName.value))
const marginPresets = computed(() => MARGIN_PRESETS[unitName.value] ?? MARGIN_PRESETS.px)
const toPx = (value: number) => unit2px(value, unitMode.value)
const formatValue = (px: number) => {
  const decimals = unitMode.value === UnitMode.PX ? 1 : 2
  return String(Number(px2unit(px, unitMode.value).toFixed(decimals)))
}

// ─── Target ──────────────────────────────────────────────────

const targetBounds = computed(() => {
  // Re-read on selection changes and canvas edits
  void canvasObject.value
  void canvasVersion.value
  return getTargetBounds(target.value)
})

const targetSizeLabel = computed(() => {
  const bounds = targetBounds.value
  if (!bounds) return ''
  return `${formatValue(bounds.width)} × ${formatValue(bounds.height)} ${unitLabel.value}`
})

const buildGrid = (bounds: GuideBounds): GuideSpec[] => {
  return gridGuides(bounds, {
    columns: Number(grid.columns) || 1,
    rows: Number(grid.rows) || 1,
    gutter: toPx(Number(grid.gutter) || 0),
    margin: toPx(Number(grid.margin) || 0),
  })
}

/** Guide lines of a layout, mapped into the 40 × 28 preview box */
const previewLines = (build: (bounds: GuideBounds) => GuideSpec[]) => {
  const bounds = targetBounds.value ?? FALLBACK_BOUNDS
  return build(bounds).map(({ axis, position }) => {
    if (axis === 'vertical') {
      const x = ((position - bounds.left) / bounds.width) * 40
      return { x1: x, y1: 0, x2: x, y2: 28 }
    }
    const y = ((position - bounds.top) / bounds.height) * 28
    return { x1: 0, y1: y, x2: 40, y2: y }
  })
}

const apply = (build: (bounds: GuideBounds) => GuideSpec[]) => {
  const bounds = targetBounds.value
  if (!bounds) return
  const guides = build(bounds)
  if (!guides.length) {
    toast({ title: 'Nothing to add', description: 'These values leave no room for guides on the target.' })
    return
  }
  if (!addGuides(guides)) {
    toast({ title: 'Already there', description: 'Every guide in this layout already exists.' })
  }
}

// ─── Guide list ──────────────────────────────────────────────

const onPositionChange = (row: GuideRow, event: Event) => {
  const input = event.target as HTMLInputElement
  const value = parseFloat(input.value)
  if (Number.isNaN(value)) {
    input.value = formatValue(row.position)
    return
  }
  moveGuide(row.line, toPx(value))
}

const addSingleGuide = () => {
  const value = Number(newPosition.value)
  if (Number.isNaN(value)) return
  if (!addGuides([{ axis: newAxis.value, position: toPx(value) }])) {
    toast({ title: 'Already there', description: 'A guide already exists at that position.' })
  }
}

const setSnapToGuides = (value: boolean) => {
  snapToGuides.value = value
}

// ─── Canvas sync ─────────────────────────────────────────────

const refresh = () => {
  canvasVersion.value++
  rows.value = listGuides()
}

let detachCanvas: (() => void) | undefined

const attachCanvas = () => {
  const [canvas] = useCanvas()
  if (!canvas) return
  const events = [
    'object:added',
    'object:removed',
    'object:modified',
    'selection:created',
    'selection:updated',
    'selection:cleared',
    'referenceline:mouseup',
    GUIDES_CHANGED_EVENT,
  ]
  // Event names are a mix of Fabric's and our own, so they are untyped here
  const disposers: VoidFunction[] = events.map((name) => (canvas as any).on(name, refresh))
  detachCanvas = () => disposers.forEach((dispose) => dispose())
  refresh()
}

// ─── Panel position ──────────────────────────────────────────

const position = reactive({ x: 0, y: 0 })
let placed = false

/** First open: beside the right sidebar, below the header */
const placeDefault = () => {
  position.x = Math.max(16, window.innerWidth - 280 - PANEL_WIDTH - 24)
  position.y = 96
  placed = true
}

const startDrag = (event: MouseEvent) => {
  const offsetX = event.clientX - position.x
  const offsetY = event.clientY - position.y
  const move = (moveEvent: MouseEvent) => {
    position.x = Math.min(Math.max(0, moveEvent.clientX - offsetX), window.innerWidth - 80)
    position.y = Math.min(Math.max(0, moveEvent.clientY - offsetY), window.innerHeight - 40)
  }
  const stop = () => {
    window.removeEventListener('mousemove', move)
    window.removeEventListener('mouseup', stop)
  }
  window.addEventListener('mousemove', move)
  window.addEventListener('mouseup', stop)
}

watch(
  guidesPanelOpen,
  (open) => {
    detachCanvas?.()
    detachCanvas = undefined
    if (!open) return
    if (!placed) placeDefault()
    attachCanvas()
  },
  { immediate: true },
)

onBeforeUnmount(() => {
  detachCanvas?.()
  guidesPanelOpen.value = false
})
</script>

<style scoped>
.section-title {
  @apply mb-1.5 text-[10px] font-semibold uppercase tracking-wide text-muted-foreground;
}

.preset-button {
  @apply flex flex-col items-center gap-1 rounded-md border border-border/60 bg-muted/30 px-1 pb-1 pt-1.5 text-[10px] text-muted-foreground transition-colors;
}

.chip-button {
  @apply h-7 rounded-md border border-border/60 bg-muted/30 px-1 text-[11px] tabular-nums text-muted-foreground transition-colors;
}

.preset-button:hover:not(:disabled),
.chip-button:hover:not(:disabled) {
  @apply bg-accent text-foreground;
}

.preset-button:disabled,
.chip-button:disabled,
.icon-button:disabled {
  @apply pointer-events-none opacity-40;
}

.icon-button {
  @apply inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-md text-muted-foreground transition-colors;
}

.icon-button:hover {
  @apply bg-accent text-foreground;
}

.axis-badge {
  @apply inline-flex h-6 w-5 shrink-0 items-center justify-center rounded bg-muted text-[10px] font-semibold text-muted-foreground;
}
</style>
