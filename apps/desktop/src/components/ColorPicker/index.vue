<template>
  <div class="w-full select-none">
    <div class="space-y-2.5 p-2">
      <div class="relative h-36 rounded-md">
        <Saturation :value="color" :hue="hue" @colorChange="value => changeColor(value)" />
      </div>

      <div class="flex items-center gap-1.5">
        <Button
          variant="ghost"
          size="sm"
          class="h-7 w-7 shrink-0 p-0 text-muted-foreground hover:text-foreground"
          title="Pick a color from the screen"
          aria-label="Pick a color from the screen"
          @click="openEyeDropper()"
        >
          <Pipette class="!size-3.5" />
        </Button>
        <div class="min-w-0 flex-1 space-y-1">
          <Hue :value="color" :hue="hue" @colorChange="value => changeColor(value)" />
          <Alpha :value="color" @colorChange="value => changeColor(value)" />
        </div>
      </div>

      <div class="flex gap-1">
        <EditableInput class="min-w-0 flex-1" :value="color" @colorChange="value => changeColor(value)" />
        <div class="relative w-[58px] shrink-0">
          <Input
            type="number"
            :model-value="alphaPercent"
            min="0"
            max="100"
            aria-label="Opacity"
            :class="[NUMBER_FIELD, 'pl-2 pr-5']"
            @update:model-value="setAlpha"
          />
          <span class="pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 font-mono text-xs text-muted-foreground">%</span>
        </div>
      </div>

      <div class="grid grid-cols-3 gap-1">
        <div v-for="channel in RGB_CHANNELS" :key="channel" class="relative">
          <span class="pointer-events-none absolute left-2 top-1/2 -translate-y-1/2 text-[10px] font-medium uppercase text-muted-foreground">{{ channel }}</span>
          <Input
            type="number"
            :model-value="color[channel]"
            min="0"
            max="255"
            :aria-label="CHANNEL_LABELS[channel]"
            :class="[NUMBER_FIELD, 'pl-6 pr-1.5']"
            @update:model-value="v => setChannel(channel, v)"
          />
        </div>
      </div>
    </div>

    <div v-for="section in swatchSections" :key="section.label" class="space-y-1.5 border-t p-2">
      <div class="text-[10px] font-medium text-muted-foreground">{{ section.label }}</div>
      <div class="grid grid-cols-10 gap-1">
        <button
          v-for="c in section.colors"
          :key="c"
          type="button"
          :title="c"
          :aria-label="`Use ${c}`"
          class="bg-checker relative aspect-square overflow-hidden rounded-[4px] transition-transform hover:scale-110 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          :class="{ 'ring-2 ring-foreground/70 ring-offset-1 ring-offset-background': isCurrentColor(c) }"
          @click="selectPresetColor(c)"
        >
          <span class="absolute inset-0 rounded-[inherit] ring-1 ring-inset ring-black/10 dark:ring-white/10" :style="{ background: c }"></span>
        </button>
      </div>
    </div>
  </div>
</template>

<script lang="ts" setup>
import { computed, onMounted, onUnmounted, ref, watch } from 'vue'
import tinycolor, { ColorFormats } from 'tinycolor2'
import { debounce } from 'lodash-es'
import useCanvas from '@/views/Canvas/useCanvas'
import { WorkSpaceThumbType } from '@/configs/canvas'
import { FabricObject } from 'fabric'

import Alpha from './Alpha.vue'
import Hue from './Hue.vue'
import Saturation from './Saturation.vue'
import EditableInput from './EditableInput.vue'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Pipette } from '@lucide/vue'

import { toast } from '@/components/ui/toast/use-toast'

const props = defineProps({
  modelValue: {
    type: String,
    default: '#e86b99',
  },
})

const emit = defineEmits<{
  (event: 'update:modelValue', payload: string): void
}>()

const RECENT_COLORS = 'RECENT_COLORS'

const presetColorConfig = [
  ['#7f7f7f', '#f2f2f2'],
  ['#0d0d0d', '#808080'],
  ['#1c1a10', '#ddd8c3'],
  ['#0e243d', '#c6d9f0'],
  ['#233f5e', '#dae5f0'],
  ['#632623', '#f2dbdb'],
  ['#4d602c', '#eaf1de'],
  ['#3f3150', '#e6e0ec'],
  ['#1e5867', '#d9eef3'],
  ['#99490f', '#fee9da'],
]

const gradient = (startColor: string, endColor: string, step: number) => {
  const _startColor = tinycolor(startColor).toRgb()
  const _endColor = tinycolor(endColor).toRgb()

  const rStep = (_endColor.r - _startColor.r) / step
  const gStep = (_endColor.g - _startColor.g) / step
  const bStep = (_endColor.b - _startColor.b) / step
  const gradientColorArr = []

  for (let i = 0; i < step; i++) {
    const gradientColor = tinycolor({
      r: _startColor.r + rStep * i,
      g: _startColor.g + gStep * i,
      b: _startColor.b + bStep * i,
    }).toRgbString()
    gradientColorArr.push(gradientColor)
  }
  return gradientColorArr
}

const getPresetColors = () => {
  const presetColors = []
  for (const color of presetColorConfig) {
    presetColors.push(gradient(color[1], color[0], 5))
  }
  return presetColors
}

const themeColors = ['#000000', '#ffffff', '#eeece1', '#1e497b', '#4e81bb', '#e2534d', '#9aba60', '#8165a0', '#47acc5', '#f9974c']
const standardColors = ['#c21401', '#ff1e02', '#ffc12a', '#ffff3a', '#90cf5b', '#00af57', '#00afee', '#0071be', '#00215f', '#72349d']

const hue = ref(-1)
const recentColors = ref<string[]>([])

const color = computed({
  get() {
    return tinycolor(props.modelValue).toRgb()
  },
  set(rgba: ColorFormats.RGBA) {
    const rgbaString = `rgba(${[rgba.r, rgba.g, rgba.b, rgba.a].join(',')})`
    emit('update:modelValue', rgbaString)
  },
})

const presetColors = getPresetColors()

const currentColor = computed(() => {
  return `rgba(${[color.value.r, color.value.g, color.value.b, color.value.a].join(',')})`
})

const selectPresetColor = (colorString: string) => {
  hue.value = tinycolor(colorString).toHsl().h
  emit('update:modelValue', colorString)
}

// When selecting a non-preset color, add it to the recent colors list
const updateRecentColorsCache = debounce(function() {
  const _color = tinycolor(color.value).toRgbString()
  if (!recentColors.value.includes(_color)) {
    recentColors.value = [_color, ...recentColors.value]

    const maxLength = 10
    if (recentColors.value.length > maxLength) {
      recentColors.value = recentColors.value.slice(0, maxLength)
    }
  }
}, 300, { trailing: true })

// Collect unique fill/stroke colors from all objects on the canvas
const [canvasInstance] = useCanvas()
const canvasVersion = ref(0)
let canvasCleanup: (() => void) | null = null

onMounted(() => {
  const recentColorsCache = localStorage.getItem(RECENT_COLORS)
  if (recentColorsCache) recentColors.value = JSON.parse(recentColorsCache)

  // Listen to canvas events to update canvas colors
  if (canvasInstance) {
    const updateCanvasColors = () => { canvasVersion.value++ }
    canvasInstance.on('object:added', updateCanvasColors)
    canvasInstance.on('object:removed', updateCanvasColors)
    canvasInstance.on('object:modified', updateCanvasColors)
    canvasCleanup = () => {
      canvasInstance.off('object:added', updateCanvasColors)
      canvasInstance.off('object:removed', updateCanvasColors)
      canvasInstance.off('object:modified', updateCanvasColors)
    }
  }
})

onUnmounted(() => {
  canvasCleanup?.()
})

watch(recentColors, () => {
  const recentColorsCache = JSON.stringify(recentColors.value)
  localStorage.setItem(RECENT_COLORS, recentColorsCache)
})

const canvasColors = computed(() => {
  // Depend on canvasVersion to recompute when objects change
  canvasVersion.value

  if (!canvasInstance) return []

  const objects = canvasInstance.getObjects() as FabricObject[]
  const colorSet = new Set<string>()

  const collectColor = (colorValue: unknown) => {
    if (!colorValue || typeof colorValue !== 'string') return
    // Skip gradients, patterns, or transparent
    if (colorValue.startsWith('url') || colorValue === 'transparent' || colorValue === '') return
    try {
      const tc = tinycolor(colorValue)
      if (tc.isValid() && tc.getAlpha() > 0) {
        const rgb = tc.toRgbString()
        colorSet.add(rgb)
      }
    } catch {
      // skip invalid
    }
  }

  const traverseObjects = (objs: FabricObject[]) => {
    for (const obj of objs) {
      // Skip workspace thumb / draw area objects
      if (WorkSpaceThumbType.includes(obj.id)) continue

      // Collect fill color
      collectColor(obj.fill)

      // Collect stroke color
      collectColor(obj.stroke)

      // Traverse group children
      if ((obj as any)._objects && (obj as any)._objects.length) {
        traverseObjects((obj as any)._objects)
      }
    }
  }

  traverseObjects(objects)

  // Convert to array, limit to 16
  return Array.from(colorSet).slice(0, 16)
})

const changeColor = (value: ColorFormats.RGBA | ColorFormats.HSLA | ColorFormats.HSVA) => {
  if ('h' in value) {
    hue.value = value.h
    color.value = tinycolor(value).toRgb()
  }
  else {
    hue.value = tinycolor(value).toHsl().h
    color.value = value
  }

  updateRecentColorsCache()
}

// Numeric fields share the filled, borderless look of the font dropdown's search box
const NUMBER_FIELD = 'h-7 border-transparent bg-muted font-mono text-xs [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none'
const RGB_CHANNELS = ['r', 'g', 'b'] as const
const CHANNEL_LABELS = { r: 'Red', g: 'Green', b: 'Blue' }

const alphaPercent = computed(() => Math.round(color.value.a * 100))

// Ignores the empty / partial states a number field passes through while typing
const parseField = (value: string | number, max: number) => {
  if (value === '' || value === null || value === undefined) return null
  const n = Number(value)
  return Number.isFinite(n) ? Math.min(max, Math.max(0, Math.round(n))) : null
}

const setAlpha = (value: string | number) => {
  const percent = parseField(value, 100)
  if (percent !== null) changeColor({ ...color.value, a: percent / 100 })
}

const setChannel = (channel: typeof RGB_CHANNELS[number], value: string | number) => {
  const n = parseField(value, 255)
  if (n !== null) changeColor({ ...color.value, [channel]: n })
}

const isCurrentColor = (c: string) => tinycolor.equals(c, currentColor.value)

const swatchSections = computed(() => [
  { label: 'Recent', colors: recentColors.value },
  { label: 'Used on canvas', colors: canvasColors.value },
].filter(section => section.colors.length))

// Open eyedropper
// Check if the environment supports native eyedropper, use native if available, otherwise use custom one
const openEyeDropper = () => {
  const isSupportedEyeDropper = 'EyeDropper' in window

  if (isSupportedEyeDropper) browserEyeDropper()
  else customEyeDropper()
}

// Native eyedropper
const browserEyeDropper = () => {
  toast({
    title: 'Eyedropper Active',
    description: 'Press ESC to close the eyedropper',
  })

  // eslint-disable-next-line
  const eyeDropper = new (window as any).EyeDropper()
  eyeDropper.open().then((result: { sRGBHex: string }) => {
    const tColor = tinycolor(result.sRGBHex)
    hue.value = tColor.toHsl().h
    color.value = tColor.toRgb()

    updateRecentColorsCache()
  }).catch(() => {
    toast({
      title: 'Eyedropper Closed',
      description: 'Eyedropper has been closed',
    })
  })
}

// Pick from the editor canvas. WebKit (the Tauri webview on macOS) has no native EyeDropper,
// so read the pixel under the pointer straight from Fabric's render canvas.
let stopPicking: (() => void) | null = null
onUnmounted(() => stopPicking?.())

// The first opaque background behind the canvas: what transparent pixels show through to
const backdropColor = (el: HTMLElement | null) => {
  for (; el; el = el.parentElement) {
    const bg = tinycolor(getComputedStyle(el).backgroundColor)
    if (bg.getAlpha() > 0) return bg.toRgb()
  }
  return { r: 255, g: 255, b: 255, a: 1 }
}

// Loupe geometry: an odd grid so one pixel sits in the middle
const LOUPE_GRID = 15
const LOUPE_CELL = 8
const LOUPE_SIZE = LOUPE_GRID * LOUPE_CELL

const customEyeDropper = () => {
  stopPicking?.()
  const source = canvasInstance?.lowerCanvasEl
  const ctx = source?.getContext('2d')
  if (!source || !ctx) {
    toast({ title: 'Eyedropper unavailable', description: 'Open a design to pick colors from the canvas', variant: 'destructive' })
    return
  }

  const rect = source.getBoundingClientRect()
  const scaleX = source.width / rect.width
  const scaleY = source.height / rect.height
  const backdrop = backdropColor(source.parentElement)

  // Returns the color as seen on screen (composited over the backdrop), or null off-canvas
  // The canvas pixel under the pointer, or null off-canvas
  const pixelAt = (e: PointerEvent) => {
    const x = Math.floor((e.clientX - rect.left) * scaleX)
    const y = Math.floor((e.clientY - rect.top) * scaleY)
    return x < 0 || y < 0 || x >= source.width || y >= source.height ? null : { x, y }
  }
  const sample = (e: PointerEvent): ColorFormats.RGBA | null => {
    const pixel = pixelAt(e)
    if (!pixel) return null
    const { x, y } = pixel
    try {
      const [r, g, b, a] = ctx.getImageData(x, y, 1, 1).data
      const alpha = a / 255
      const mix = (c: number, bg: number) => Math.round(c * alpha + bg * (1 - alpha))
      return { r: mix(r, backdrop.r), g: mix(g, backdrop.g), b: mix(b, backdrop.b), a: 1 }
    }
    catch {
      return null // canvas tainted by a cross-origin image
    }
  }

  // Covers the whole window so clicks never reach the canvas or close the popover
  const mask = document.createElement('div')
  mask.style.cssText = 'position: fixed; inset: 0; z-index: 9999; cursor: default;'

  // Loupe: the pixels around the pointer, magnified, with the one that will be picked outlined
  const dpr = window.devicePixelRatio || 1
  const loupe = document.createElement('div')
  loupe.style.cssText = 'position: absolute; display: none; pointer-events: none; transform: translate(-50%, -50%);'
  const lens = document.createElement('canvas')
  lens.width = lens.height = LOUPE_SIZE * dpr
  lens.style.cssText = `display: block; width: ${LOUPE_SIZE}px; height: ${LOUPE_SIZE}px; border-radius: 9999px; border: 3px solid #fff; box-shadow: 0 0 0 1px rgba(0,0,0,.25), 0 6px 20px rgba(0,0,0,.35); box-sizing: content-box;`
  const label = document.createElement('div')
  label.style.cssText = 'position: absolute; left: 50%; top: calc(100% + 8px); transform: translateX(-50%); padding: 2px 8px; border-radius: 9999px; background: rgba(0,0,0,.75); color: #fff; font: 500 11px ui-monospace, SFMono-Regular, Menlo, monospace; white-space: nowrap;'
  loupe.append(lens, label)
  mask.appendChild(loupe)
  document.body.appendChild(mask)

  const lensCtx = lens.getContext('2d')!
  lensCtx.scale(dpr, dpr)
  lensCtx.imageSmoothingEnabled = false
  const half = Math.floor(LOUPE_GRID / 2)

  const drawLens = (px: number, py: number) => {
    // The backdrop under transparent pixels and beyond the canvas edge, as on screen
    lensCtx.fillStyle = tinycolor(backdrop).toRgbString()
    lensCtx.fillRect(0, 0, LOUPE_SIZE, LOUPE_SIZE)
    // Copy only the part of the grid that lies on the canvas, so cells stay aligned at the edges
    const sx = Math.max(0, px - half)
    const sy = Math.max(0, py - half)
    const sw = Math.min(source.width, px + half + 1) - sx
    const sh = Math.min(source.height, py + half + 1) - sy
    if (sw > 0 && sh > 0) {
      lensCtx.drawImage(source, sx, sy, sw, sh, (sx - px + half) * LOUPE_CELL, (sy - py + half) * LOUPE_CELL, sw * LOUPE_CELL, sh * LOUPE_CELL)
    }
    lensCtx.lineWidth = 1 / dpr
    lensCtx.strokeStyle = 'rgba(128,128,128,.25)'
    lensCtx.beginPath()
    for (let i = 1; i < LOUPE_GRID; i++) {
      const p = i * LOUPE_CELL
      lensCtx.moveTo(p, 0)
      lensCtx.lineTo(p, LOUPE_SIZE)
      lensCtx.moveTo(0, p)
      lensCtx.lineTo(LOUPE_SIZE, p)
    }
    lensCtx.stroke()
    // The picked pixel: a white square inside a dark one, visible on any color
    const c = half * LOUPE_CELL
    lensCtx.lineWidth = 1
    lensCtx.strokeStyle = 'rgba(0,0,0,.7)'
    lensCtx.strokeRect(c - 0.5, c - 0.5, LOUPE_CELL + 1, LOUPE_CELL + 1)
    lensCtx.strokeStyle = '#fff'
    lensCtx.strokeRect(c + 0.5, c + 0.5, LOUPE_CELL - 1, LOUPE_CELL - 1)
  }

  const onMove = (e: PointerEvent) => {
    const pixel = pixelAt(e)
    const picked = sample(e)
    // The loupe's center stands in for the cursor over the canvas
    mask.style.cursor = pixel ? 'none' : 'default'
    loupe.style.display = pixel ? 'block' : 'none'
    if (!pixel) return
    loupe.style.left = e.clientX + 'px'
    loupe.style.top = e.clientY + 'px'
    drawLens(pixel.x, pixel.y)
    label.textContent = picked ? tinycolor(picked).toHexString().toUpperCase() : ''
    label.style.display = picked ? 'block' : 'none'
  }

  // Capture-phase handlers on window run before the popover's outside-click detection
  const swallow = (e: Event) => {
    e.stopPropagation()
    e.preventDefault()
  }
  const onDown = (e: PointerEvent) => {
    swallow(e)
    const picked = e.button === 0 ? sample(e) : null
    if (picked) {
      hue.value = tinycolor(picked).toHsl().h
      color.value = picked
      updateRecentColorsCache()
    }
    // Keep the mask until the press ends, so the release doesn't land on the canvas
    window.addEventListener('pointerup', onUp, true)
  }
  const onUp = (e: PointerEvent) => {
    swallow(e)
    setTimeout(cleanup)
  }
  const onKey = (e: KeyboardEvent) => {
    if (e.key !== 'Escape') return
    swallow(e)
    cleanup()
  }

  const cleanup = () => {
    mask.remove()
    mask.removeEventListener('pointermove', onMove)
    mask.removeEventListener('contextmenu', swallow)
    window.removeEventListener('pointerdown', onDown, true)
    window.removeEventListener('pointerup', onUp, true)
    window.removeEventListener('keydown', onKey, true)
    stopPicking = null
  }

  mask.addEventListener('pointermove', onMove)
  mask.addEventListener('contextmenu', swallow)
  window.addEventListener('pointerdown', onDown, true)
  window.addEventListener('keydown', onKey, true)
  stopPicking = cleanup
}
</script>

<style lang="scss" scoped>
</style>