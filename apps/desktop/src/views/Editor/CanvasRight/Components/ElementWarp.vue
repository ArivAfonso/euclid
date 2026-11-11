<template>
  <PanelSection title="Warp">
    <template #actions>
      <div :class="SEGMENTED_CLASS" class="mr-0.5 h-[22px]" role="tablist">
        <button
          v-for="item in tabs"
          :key="item.value"
          type="button"
          role="tab"
          :aria-selected="tab === item.value"
          :data-active="tab === item.value || undefined"
          :class="SEGMENT_CLASS"
          class="flex items-center gap-1 px-2 text-[11px]"
          @click="tab = item.value"
        ><component :is="item.icon" class="h-3 w-3 stroke-[1.75]" />{{ item.label }}</button>
      </div>
      <PropIconButton v-if="isActive" label="Reset warp" @click="removeWarp"><RotateCcw /></PropIconButton>
    </template>

    <!-- 2D warp -->
    <template v-if="tab === 'warp'">
      <div class="grid grid-cols-4 gap-1 pb-1">
        <button
          v-for="item in WARP_PRESETS"
          :key="item.kind"
          type="button"
          :title="item.label"
          :aria-label="item.label"
          :aria-pressed="warp.kind === item.kind"
          :class="[
            'flex h-8 items-center justify-center rounded-[5px] px-1 transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring',
            warp.kind === item.kind
              ? 'bg-prop-active text-prop-value ring-1 ring-inset ring-prop-value/30'
              : 'bg-prop-box text-prop-icon hover:bg-prop-box-hover hover:text-prop-value',
          ]"
          @click="pickPreset(item.kind)"
        >
          <span class="block h-6 w-full" :style="maskStyle(presetPreviews[item.kind])"></span>
        </button>
      </div>

      <template v-if="warp.kind !== 'none'">
        <PropRow v-if="preset.bend" :label="bendLabel">
          <PropSlider :model-value="warp.bend" :min="-100" :max="100" @update:model-value="(value) => change({ bend: value })" @commit="commit" />
          <template #trailing><span class="w-6" /></template>
        </PropRow>
        <PropRow v-if="preset.frequency" label="Waves">
          <PropSlider :model-value="warp.frequency" :min="0.5" :max="5" :step="0.25" :precision="2" @update:model-value="(value) => change({ frequency: value })" @commit="commit" />
          <template #trailing><span class="w-6" /></template>
        </PropRow>
        <PropRow v-if="!preset.handles" label="Distort">
          <PropNumber prefix="H" title="Horizontal distortion" :min="-100" :max="100" :model-value="Math.round(warp.horizontal)" @update:model-value="(value) => change({ horizontal: value })" @commit="commit" />
          <PropNumber prefix="V" title="Vertical distortion" :min="-100" :max="100" :model-value="Math.round(warp.vertical)" @update:model-value="(value) => change({ vertical: value })" @commit="commit" />
          <template #trailing><span class="w-6" /></template>
        </PropRow>
        <PropRow label="Points">
          <template v-if="preset.handles">
            <button
              type="button"
              :class="TEXT_BUTTON_CLASS"
              class="flex-1"
              :data-active="editing || undefined"
              :title="editing ? 'Drag the points on the canvas, click outside the element when done' : 'Reshape the envelope on the canvas'"
              @click="toggleEditing"
            >
              <component :is="editing ? Check : PenTool" /><span>{{ editing ? 'Done' : 'Edit points' }}</span>
            </button>
          </template>
          <button v-else type="button" :class="TEXT_BUTTON_CLASS" class="flex-1" title="Turn this warp into points you can drag" @click="customize">
            <WandSparkles /><span>Customize</span>
          </button>
          <template #trailing>
            <PropIconButton v-if="preset.handles" label="Reset shape" @click="resetShape"><RotateCcw /></PropIconButton>
            <span v-else class="w-6" />
          </template>
        </PropRow>
      </template>
    </template>

    <!-- 3D -->
    <template v-else>
      <div class="grid grid-cols-4 gap-1 pb-1">
        <button
          v-for="item in WARP_3D_PRESETS"
          :key="item.id"
          type="button"
          :title="item.label"
          :aria-label="item.label"
          class="flex h-8 items-center justify-center rounded-[5px] bg-prop-box px-1 text-prop-icon transition-colors hover:bg-prop-box-hover hover:text-prop-value focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
          @click="pick3D(item.id)"
        >
          <span class="block h-6 w-full" :style="maskStyle(lookPreviews[item.id])"></span>
        </button>
      </div>

      <PropRow label="Surface">
        <div :class="ICON_GROUP_CLASS">
          <PropIconButton
            v-for="item in surfaces"
            :key="item.value"
            class="flex-1"
            :label="item.label"
            :active="warp.surface === item.value"
            @click="pickSurface(item.value)"
          >
            <component :is="item.icon" />
          </PropIconButton>
        </div>
      </PropRow>

      <PropRow v-for="slider in sliders3D" :key="slider.key" :label="slider.label">
        <PropSlider
          :model-value="warp[slider.key]"
          :min="slider.min"
          :max="slider.max"
          :suffix="slider.unit"
          @update:model-value="(value) => changeNumber(slider.key, value)"
          @commit="commit"
        />
        <template #trailing><span class="w-6" /></template>
      </PropRow>

      <PropRow label="Extrude">
        <PropSlider :model-value="warp.depth" :min="0" :max="100" @update:model-value="(value) => change({ depth: value })" @commit="commit" />
        <template #trailing><span class="w-6" /></template>
      </PropRow>
      <template v-if="warp.depth > 0">
        <PropRow label="Direction">
          <PropSlider :model-value="warp.depthAngle" :min="0" :max="360" suffix="°" @update:model-value="(value) => change({ depthAngle: value })" @commit="commit" />
          <template #trailing><span class="w-6" /></template>
        </PropRow>
        <PropRow label="Side">
          <PropColor label="Extrude color" :model-value="warp.depthColor" @update:model-value="(color) => apply({ depthColor: color })" />
          <template #trailing><span class="w-6" /></template>
        </PropRow>
      </template>
    </template>
  </PanelSection>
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
import {
  PanelSection, PropRow, PropNumber, PropSlider, PropColor, PropIconButton, ICON_GROUP_CLASS, TEXT_BUTTON_CLASS,
  SEGMENTED_CLASS, SEGMENT_CLASS,
} from '@/components/PropertyPanel'
import {
  Check, Cylinder, Globe, PenTool, RectangleHorizontal, Rotate3d, RotateCcw, Spline, WandSparkles,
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
