<template>
  <div class="space-y-2 border border-border/50 rounded-md p-2.5 bg-muted/20">
    <div class="flex items-center justify-between mb-1">
      <h3 class="text-xs font-bold text-foreground flex items-center gap-1.5 uppercase tracking-wide select-none">
        <div class="w-1.5 h-1.5 bg-red-600 rounded-sm"></div>
        Transform
      </h3>
      <Button
        v-if="isActive"
        variant="ghost"
        size="sm"
        class="h-5 text-[9px] px-1.5 text-muted-foreground"
        @click="removeWarp"
      >
        <RotateCcw class="h-2.5 w-2.5 mr-1" />
        Reset
      </Button>
    </div>

    <div class="grid grid-cols-2 gap-0.5 p-0.5 rounded-md bg-muted/60" role="tablist">
      <button
        v-for="item in tabs"
        :key="item.value"
        type="button"
        role="tab"
        :aria-selected="tab === item.value"
        :class="[
          'h-6 rounded text-[10px] font-semibold transition-all flex items-center justify-center gap-1',
          tab === item.value ? 'bg-background text-foreground shadow-sm' : 'text-muted-foreground hover:text-foreground',
        ]"
        @click="tab = item.value"
      >
        <component :is="item.icon" class="h-3 w-3" />
        {{ item.label }}
      </button>
    </div>

    <!-- 2D warp -->
    <template v-if="tab === 'warp'">
      <div class="grid grid-cols-4 gap-1">
        <button
          v-for="item in WARP_PRESETS"
          :key="item.kind"
          type="button"
          :title="item.label"
          :aria-pressed="warp.kind === item.kind"
          :class="[
            'flex flex-col items-center gap-0.5 rounded-md border p-1 transition-all focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring',
            warp.kind === item.kind
              ? 'border-primary bg-primary/10 text-primary ring-1 ring-primary/30'
              : 'border-border/50 bg-muted/30 text-muted-foreground hover:border-border hover:text-foreground',
          ]"
          @click="pickPreset(item.kind)"
        >
          <span class="block h-8 w-full" :style="maskStyle(presetPreviews[item.kind])"></span>
          <span class="text-[9px] font-medium leading-none truncate max-w-full">{{ item.label }}</span>
        </button>
      </div>

      <div v-if="warp.kind !== 'none'" class="space-y-2.5 pt-1">
        <div v-if="preset.bend" class="space-y-1">
          <div class="flex items-center justify-between">
            <span class="text-[9px] text-muted-foreground">{{ bendLabel }}</span>
            <span class="text-[9px] font-mono">{{ Math.round(warp.bend) }}</span>
          </div>
          <SliderWithTicks
            :model-value="[warp.bend]"
            :min="-100"
            :max="100"
            :step="1"
            :show-ticks="false"
            @update:model-value="(val) => val && change({ bend: val[0] })"
            @value-commit="commit"
          />
        </div>

        <div v-if="preset.frequency" class="space-y-1">
          <div class="flex items-center justify-between">
            <span class="text-[9px] text-muted-foreground">Waves</span>
            <span class="text-[9px] font-mono">{{ warp.frequency }}</span>
          </div>
          <SliderWithTicks
            :model-value="[warp.frequency]"
            :min="0.5"
            :max="5"
            :step="0.25"
            :show-ticks="false"
            @update:model-value="(val) => val && change({ frequency: val[0] })"
            @value-commit="commit"
          />
        </div>

        <div v-if="!preset.handles" class="grid grid-cols-2 gap-2">
          <div class="space-y-1">
            <div class="flex items-center justify-between">
              <span class="text-[9px] text-muted-foreground">Horizontal</span>
              <span class="text-[9px] font-mono">{{ Math.round(warp.horizontal) }}</span>
            </div>
            <SliderWithTicks
              :model-value="[warp.horizontal]"
              :min="-100"
              :max="100"
              :step="1"
              :show-ticks="false"
              @update:model-value="(val) => val && change({ horizontal: val[0] })"
              @value-commit="commit"
            />
          </div>
          <div class="space-y-1">
            <div class="flex items-center justify-between">
              <span class="text-[9px] text-muted-foreground">Vertical</span>
              <span class="text-[9px] font-mono">{{ Math.round(warp.vertical) }}</span>
            </div>
            <SliderWithTicks
              :model-value="[warp.vertical]"
              :min="-100"
              :max="100"
              :step="1"
              :show-ticks="false"
              @update:model-value="(val) => val && change({ vertical: val[0] })"
              @value-commit="commit"
            />
          </div>
        </div>

        <div class="grid grid-cols-2 gap-1.5">
          <template v-if="preset.handles">
            <Button
              :variant="editing ? 'secondary' : 'outline'"
              class="h-7 text-[10px] font-semibold"
              :class="editing ? 'ring-1 ring-primary/40' : ''"
              @click="toggleEditing"
            >
              <component :is="editing ? Check : PenTool" class="h-3 w-3 mr-1" />
              {{ editing ? 'Done' : 'Edit points' }}
            </Button>
            <Button variant="outline" class="h-7 text-[10px] font-semibold" @click="resetShape">
              <RotateCcw class="h-3 w-3 mr-1" />
              Reset shape
            </Button>
          </template>
          <Button
            v-else
            variant="outline"
            class="col-span-2 h-7 text-[10px] font-semibold"
            @click="customize"
          >
            <WandSparkles class="h-3 w-3 mr-1" />
            Customize with points
          </Button>
        </div>
        <p v-if="preset.handles" class="text-[9px] leading-snug text-muted-foreground">
          {{ editing ? 'Drag the points on the canvas. Click outside the element when you are done.' : 'Edit the points to reshape the envelope on the canvas.' }}
        </p>
      </div>
    </template>

    <!-- 3D -->
    <template v-else>
      <div class="grid grid-cols-4 gap-1">
        <button
          v-for="item in WARP_3D_PRESETS"
          :key="item.id"
          type="button"
          :title="item.label"
          class="flex flex-col items-center gap-0.5 rounded-md border border-border/50 bg-muted/30 p-1 text-muted-foreground transition-all hover:border-border hover:text-foreground focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
          @click="pick3D(item.id)"
        >
          <span class="block h-8 w-full" :style="maskStyle(lookPreviews[item.id])"></span>
          <span class="text-[9px] font-medium leading-none truncate max-w-full">{{ item.label }}</span>
        </button>
      </div>

      <div class="space-y-1">
        <Label class="text-[10px] text-muted-foreground">Surface</Label>
        <div class="grid grid-cols-3 gap-1">
          <IconButton
            v-for="item in surfaces"
            :key="item.value"
            :label="item.label"
            :active="warp.surface === item.value"
            compact
            @click="pickSurface(item.value)"
          >
            <component :is="item.icon" class="h-3.5 w-3.5" />
          </IconButton>
        </div>
      </div>

      <div v-for="slider in sliders3D" :key="slider.key" class="space-y-1">
        <div class="flex items-center justify-between">
          <span class="text-[9px] text-muted-foreground">{{ slider.label }}</span>
          <span class="text-[9px] font-mono">{{ Math.round(warp[slider.key]) }}{{ slider.unit }}</span>
        </div>
        <SliderWithTicks
          :model-value="[warp[slider.key]]"
          :min="slider.min"
          :max="slider.max"
          :step="1"
          :show-ticks="false"
          @update:model-value="(val) => val && changeNumber(slider.key, val[0])"
          @value-commit="commit"
        />
      </div>

      <Separator class="my-1" />

      <div class="space-y-2">
        <Label class="text-[10px] text-muted-foreground flex items-center gap-1">
          <Box class="h-2.5 w-2.5" />
          Extrude
        </Label>
        <div class="space-y-1">
          <div class="flex items-center justify-between">
            <span class="text-[9px] text-muted-foreground">Depth</span>
            <span class="text-[9px] font-mono">{{ Math.round(warp.depth) }}</span>
          </div>
          <SliderWithTicks
            :model-value="[warp.depth]"
            :min="0"
            :max="100"
            :step="1"
            :show-ticks="false"
            @update:model-value="(val) => val && change({ depth: val[0] })"
            @value-commit="commit"
          />
        </div>
        <div v-if="warp.depth > 0" class="space-y-2">
          <div class="space-y-1">
            <div class="flex items-center justify-between">
              <span class="text-[9px] text-muted-foreground">Direction</span>
              <span class="text-[9px] font-mono">{{ Math.round(warp.depthAngle) }}°</span>
            </div>
            <SliderWithTicks
              :model-value="[warp.depthAngle]"
              :min="0"
              :max="360"
              :step="1"
              :show-ticks="false"
              @update:model-value="(val) => val && change({ depthAngle: val[0] })"
              @value-commit="commit"
            />
          </div>
          <ColorField label="Color" :model-value="warp.depthColor" @update:model-value="(color) => apply({ depthColor: color })" />
        </div>
      </div>
    </template>
  </div>
</template>

<script lang="ts" setup>
import { computed, onBeforeUnmount, onMounted, reactive, ref, toRaw, watch } from 'vue'
import { storeToRefs } from 'pinia'
import { useMainStore, useTemplatesStore } from '@/store'
import useCanvas from '@/views/Canvas/useCanvas'
import {
  DEFAULT_CORNERS, DEFAULT_POINTS, WARP_3D_PRESETS, WARP_PRESETS, WarpKind, WarpSettings, WarpSurface,
  applyWarp3DPreset, applyWarpPreset, cloneWarp, fitEnvelopePatch, getWarpPreset, isWarpActive, normalizeWarp,
} from '@/utils/warp'
import {
  WarpHost, enterWarpEditing, exitWarpEditing, hasWarpHandles, isWarpEditing, setWarp,
} from '@/extension/warp'
import {
  cachedWarp3DPreview, cachedWarpPresetPreview, warp3DPreview, warpPresetPreview,
} from '@/extension/warp/preview'
import { Button } from '@/components/ui/button'
import { Label } from '@/components/ui/label'
import { Separator } from '@/components/ui/separator'
import SliderWithTicks from '@/components/ui/slider/SliderWithTicks.vue'
import IconButton from './IconButton.vue'
import ColorField from './ColorField.vue'
import {
  Box, Check, Cylinder, Globe, PenTool, RectangleHorizontal, Rotate3d, RotateCcw, Spline, WandSparkles,
} from 'lucide-vue-next'

type NumericKey = 'rotateX' | 'rotateY' | 'perspective' | 'curvature' | 'shading'

const mainStore = useMainStore()
const templatesStore = useTemplatesStore()
const { canvasObject } = storeToRefs(mainStore)
const [canvas] = useCanvas()

// The raw object: warps are cached by identity, which a reactive proxy would break
const element = computed(() => (canvasObject.value ? toRaw(canvasObject.value) as WarpHost : undefined))
const warp = ref<WarpSettings>(normalizeWarp(element.value?.warp))
const editing = ref(false)
const tab = ref<'warp' | '3d'>('warp')

const tabs = [
  { value: 'warp' as const, label: 'Warp', icon: Spline },
  { value: '3d' as const, label: '3D', icon: Rotate3d },
]

const surfaces: { value: WarpSurface; label: string; icon: any }[] = [
  { value: 'plane', label: 'Flat', icon: RectangleHorizontal },
  { value: 'cylinder', label: 'Cylinder', icon: Cylinder },
  { value: 'sphere', label: 'Sphere', icon: Globe },
]

const preset = computed(() => getWarpPreset(warp.value.kind))
const isActive = computed(() => isWarpActive(warp.value))
const bendLabel = computed(() => {
  if (warp.value.kind === 'circle') return 'Wrap'
  if (warp.value.kind === 'angle') return 'Slope'
  if (warp.value.kind === 'twist') return 'Twist'
  return 'Bend'
})

const sliders3D = computed(() => {
  const list: { key: NumericKey; label: string; min: number; max: number; unit: string }[] = []
  if (warp.value.surface !== 'plane') list.push({ key: 'curvature', label: 'Wrap', min: 0, max: 100, unit: '' })
  list.push(
    { key: 'rotateX', label: 'Tilt', min: -85, max: 85, unit: '°' },
    { key: 'rotateY', label: 'Turn', min: -180, max: 180, unit: '°' },
    { key: 'perspective', label: 'Perspective', min: 0, max: 100, unit: '' },
    { key: 'shading', label: 'Shading', min: 0, max: 100, unit: '' },
  )
  return list
})

// ─── Preset thumbnails (drawn through the warp engine) ───

const PREVIEW_BOX = { width: 200, height: 52 }
const previewWarp = (kind: WarpKind): WarpSettings => {
  if (kind !== 'custom') return applyWarpPreset(undefined, kind)
  // Show what Custom is for: a hand-shaped envelope
  const shaped = normalizeWarp({ kind: 'arcUpper', bend: 70, horizontal: 25 })
  return normalizeWarp({ kind: 'custom', points: fitEnvelopePatch(shaped, PREVIEW_BOX) })
}
const previewLabel = (kind: WarpKind, label: string) => (kind === 'circle' ? 'CIRCLE · TEXT ·' : label.toUpperCase())

// Already drawn ones show at once; the rest are drawn later (see fillPreviews)
const presetPreviews = reactive(
  Object.fromEntries(WARP_PRESETS.map((item) => [item.kind, cachedWarpPresetPreview(item.kind)])) as Record<WarpKind, string>,
)
const lookPreviews = reactive(
  Object.fromEntries(WARP_3D_PRESETS.map((item) => [item.id, cachedWarp3DPreview(item.id)])) as Record<string, string>,
)

const whenIdle = (fn: (deadline?: IdleDeadline) => void) => {
  if (typeof window.requestIdleCallback === 'function') window.requestIdleCallback(fn, { timeout: 400 })
  else window.setTimeout(() => fn(), 16)
}

let previewsDisposed = false

/**
 * Draw the visible tab's missing thumbnails while the browser is idle, a few
 * per slice — never in the click that selected the element and opened this
 * panel.
 */
const fillPreviews = () => {
  const pending: (() => void)[] = tab.value === 'warp'
    ? WARP_PRESETS.filter((item) => !presetPreviews[item.kind]).map((item) => () => {
      presetPreviews[item.kind] = warpPresetPreview(item.kind, previewLabel(item.kind, item.label), previewWarp(item.kind))
    })
    : WARP_3D_PRESETS.filter((item) => !lookPreviews[item.id]).map((item) => () => {
      lookPreviews[item.id] = warp3DPreview(item.id, applyWarp3DPreset(undefined, item.id))
    })
  const step = (deadline?: IdleDeadline) => {
    if (previewsDisposed) return
    do {
      pending.shift()?.()
    } while (pending.length && deadline && !deadline.didTimeout && deadline.timeRemaining() > 6)
    if (pending.length) whenIdle(step)
  }
  if (pending.length) whenIdle(step)
}

onMounted(fillPreviews)
watch(tab, fillPreviews)
onBeforeUnmount(() => {
  previewsDisposed = true
})

const maskStyle = (url?: string) => {
  if (!url) return {}
  const image = `url(${url})`
  return {
    backgroundColor: 'currentColor',
    WebkitMaskImage: image,
    maskImage: image,
    WebkitMaskSize: 'contain',
    maskSize: 'contain',
    WebkitMaskRepeat: 'no-repeat',
    maskRepeat: 'no-repeat',
    WebkitMaskPosition: 'center',
    maskPosition: 'center',
  }
}

// ─── Element ⇄ panel ───

/** State before the edits not yet recorded in history (slider drags). */
let origin: { warp: WarpSettings | null; left: number; top: number; target: WarpHost } | null = null

const sync = () => {
  warp.value = normalizeWarp(element.value?.warp)
  editing.value = isWarpEditing(element.value)
}

watch(element, () => {
  origin = null
  sync()
}, { immediate: true })

const onWarpEvent = (event: { target?: WarpHost }) => {
  if (!event?.target || event.target === element.value) sync()
}

onMounted(() => {
  canvas?.on('object:modified' as any, onWarpEvent)
  canvas?.on('warp:changed' as any, onWarpEvent)
  canvas?.on('warp:editing' as any, onWarpEvent)
})

onBeforeUnmount(() => {
  canvas?.off('object:modified' as any, onWarpEvent)
  canvas?.off('warp:changed' as any, onWarpEvent)
  canvas?.off('warp:editing' as any, onWarpEvent)
})

/** Show `next` on the canvas right away; history waits for `commit`. */
const update = (next: WarpSettings | null) => {
  const target = element.value
  if (!target) return
  if (!origin || origin.target !== target) {
    origin = { warp: target.warp ? cloneWarp(target.warp) : null, left: target.left, top: target.top, target }
  }
  const kindBefore = target.warp?.kind
  setWarp(target, next)
  // Handles are built per kind (16 for Custom, 4 for Distort)
  if (isWarpEditing(target) && (target.warp?.kind !== kindBefore || !hasWarpHandles(target))) exitWarpEditing(target)
  warp.value = normalizeWarp(target.warp)
  canvas?.requestRenderAll()
}

/** Record everything since the last commit as one undo step. */
const commit = () => {
  const target = element.value
  if (!target || !origin || origin.target !== target) return
  const next = { warp: target.warp ? cloneWarp(target.warp) : null, left: target.left, top: target.top }
  // modifedElement snapshots the current values as "before"
  target.set({ warp: origin.warp, left: origin.left, top: origin.top })
  origin = null
  templatesStore.modifedElement(target, next)
  sync()
}

const change = (patch: Partial<WarpSettings>) => update(normalizeWarp({ ...warp.value, ...patch }))

const changeNumber = (key: NumericKey, value: number) => change({ [key]: value } as Partial<WarpSettings>)

const apply = (patch: Partial<WarpSettings>) => {
  change(patch)
  commit()
}

const pickPreset = (kind: WarpKind) => {
  const target = element.value
  if (!target) return
  if (kind === warp.value.kind) {
    // Picking the current preset again keeps its tweaks
    if (preset.value.handles) enterWarpEditing(target)
    sync()
    return
  }
  if (kind === 'custom') return customize()
  update(kind === 'none' ? (has3DOrDepth(warp.value) ? applyWarpPreset(warp.value, 'none') : null) : applyWarpPreset(warp.value, kind))
  commit()
  if (kind === 'distort') enterWarpEditing(target)
  sync()
}

const has3DOrDepth = (settings: WarpSettings) => isWarpActive({ ...settings, kind: 'none', horizontal: 0, vertical: 0 })

/** Turn the current envelope into editable points (Custom) and start editing. */
const customize = () => {
  const target = element.value
  if (!target) return
  const current = warp.value
  const points = current.kind === 'none' || current.kind === 'custom'
    ? [...(current.points ?? DEFAULT_POINTS)]
    : fitEnvelopePatch(current, { width: target.width, height: target.height })
  update(normalizeWarp({ ...current, kind: 'custom', points, bend: 0, horizontal: 0, vertical: 0, corners: undefined }))
  commit()
  enterWarpEditing(target)
  sync()
}

const resetShape = () => {
  if (warp.value.kind === 'custom') apply({ points: [...DEFAULT_POINTS] })
  else apply({ corners: [...DEFAULT_CORNERS] })
}

const toggleEditing = () => {
  const target = element.value
  if (!target) return
  if (isWarpEditing(target)) exitWarpEditing(target)
  else enterWarpEditing(target)
  sync()
}

const pick3D = (id: string) => {
  update(applyWarp3DPreset(warp.value, id))
  commit()
}

const pickSurface = (surface: WarpSurface) => {
  apply({ surface, curvature: surface !== 'plane' && warp.value.curvature === 0 ? 50 : warp.value.curvature })
}

const removeWarp = () => {
  const target = element.value
  if (target && isWarpEditing(target)) exitWarpEditing(target)
  update(null)
  commit()
}
</script>
