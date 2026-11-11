<template>
  <Teleport to="body">
    <div
      ref="menuEl"
      role="toolbar"
      :aria-label="ariaLabel"
      :aria-hidden="!shown"
      class="bubble-menu glass fixed left-0 top-0 z-40 flex items-center gap-0.5 rounded-lg border p-1 shadow-lg select-none"
      :class="{ 'bubble-menu--hidden': !shown }"
      @mousedown="keepFocus"
    >
      <template v-for="(item, index) in items" :key="itemKey(item, index)">
        <div v-if="item.kind === 'separator'" class="mx-0.5 h-5 w-px bg-border" />

        <Button
          v-else-if="item.kind === 'button'"
          variant="ghost"
          size="sm"
          :class="[
            item.text ? 'h-7 gap-1 px-2 text-xs' : 'h-7 w-7 p-0',
            item.active && 'bg-accent text-accent-foreground',
            item.danger && 'hover:bg-destructive/10 hover:text-destructive',
          ]"
          :title="item.label"
          :aria-label="item.label"
          :aria-pressed="item.active === undefined ? undefined : item.active"
          :disabled="item.disabled"
          @click="item.onClick()"
        >
          <component :is="item.icon" class="!size-3.5" />
          <span v-if="item.text">{{ item.text }}</span>
        </Button>

        <Popover v-else-if="item.kind === 'color'">
          <PopoverTrigger as-child>
            <Button variant="ghost" size="sm" class="relative h-7 w-7 p-0" :title="item.label" :aria-label="item.label">
              <component :is="item.icon" class="!size-3.5" />
              <span class="absolute inset-x-1.5 bottom-1 h-[3px] rounded-full border border-border/60" :style="{ background: item.value }" />
            </Button>
          </PopoverTrigger>
          <ColorPickerPopoverContent side="bottom" align="center">
            <ColorPicker :model-value="item.value" @update:model-value="item.onInput" />
          </ColorPickerPopoverContent>
        </Popover>

        <DropdownMenu v-else>
          <DropdownMenuTrigger as-child>
            <Button variant="ghost" size="sm" class="h-7 w-7 p-0" :title="item.label" :aria-label="item.label">
              <component :is="item.icon" class="!size-3.5" />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="center" class="min-w-[160px]">
            <template v-for="(entry, entryIndex) in item.entries" :key="entry === 'separator' ? `separator-${entryIndex}` : entry.label">
              <DropdownMenuSeparator v-if="entry === 'separator'" />
              <DropdownMenuItem v-else class="gap-2 text-xs" :disabled="entry.disabled" @select="entry.onSelect()">
                <component :is="entry.icon" v-if="entry.icon" class="!size-3.5" />
                <span class="flex-1">{{ entry.label }}</span>
                <Check v-if="entry.checked" class="!size-3" />
              </DropdownMenuItem>
            </template>
          </DropdownMenuContent>
        </DropdownMenu>
      </template>
    </div>
  </Teleport>
</template>

<script lang="ts" setup>
import { computed, onBeforeUnmount, onMounted, ref, shallowRef, toRaw, watch } from 'vue'
import { storeToRefs } from 'pinia'
import type { FabricObject } from 'fabric'
import { Check } from 'lucide-vue-next'
import { Button } from '@/components/ui/button'
import { Popover, PopoverTrigger } from '@/components/ui/popover'
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import ColorPicker from '@/components/ColorPicker/index.vue'
import ColorPickerPopoverContent from '@/components/ColorPicker/ColorPickerPopoverContent.vue'
import { useMainStore } from '@/store'
import type { FabricCanvas } from '@/app/fabricCanvas'
import { WorkSpaceCommonType } from '@/configs/canvas'
import { ElementNames } from '@/types/elements'
import useBubbleItems, { getBubbleKind, KIND_LABELS } from './useBubbleItems'
import type { BubbleItem } from './types'

// Space between the element and the menu; below it, the size badge needs room
const GAP_ABOVE = 12
const GAP_BELOW = 36
// Closest the menu comes to the canvas edges (measured inside the rulers)
const EDGE = 8

const { canvasObject } = storeToRefs(useMainStore())

const target = shallowRef<FabricObject | null>(null)
// Fabric objects aren't reactive: bumped whenever the target may have changed
const version = ref(0)
const { items, flush } = useBubbleItems(target, version)

const ariaLabel = computed(() => `${KIND_LABELS[target.value ? getBubbleKind(target.value) : 'element']} actions`)
const itemKey = (item: BubbleItem, index: number) => (item.kind === 'separator' ? `separator-${index}` : `${item.kind}:${item.label}`)

/** Clicks on the menu leave keyboard focus where it was (canvas shortcuts keep working), except in inputs */
const keepFocus = (e: MouseEvent) => {
  if ((e.target as HTMLElement).closest('input, textarea, select')) return
  e.preventDefault()
}

// ─── Visibility & position ───
//
// Positioned in a rAF after the canvas renders, from cached canvas / menu
// sizes, and moved with a compositor-only transform written only when it
// changes. Hidden while the element is transformed, edited or cropped.

const menuEl = ref<HTMLElement>()
const shown = ref(false)

let attached: FabricCanvas | null = null
let transforming = false
let frame = 0
let x = NaN
let y = NaN
let canvasRect: DOMRect | null = null
let menuSize: { width: number; height: number } | null = null

const setShown = (value: boolean) => {
  if (shown.value !== value) shown.value = value
}

const isBusy = (obj: FabricObject) => {
  const o = obj as any
  return !!(o.isEditing || o.__isCropping)
}

const place = () => {
  frame = 0
  const obj = target.value
  const canvas = attached
  const el = menuEl.value
  if (!obj || !canvas || !el || !items.value.length || transforming || isBusy(obj)) return setShown(false)

  // Screen-space bounds of the element on the canvas
  const vpt = canvas.viewportTransform
  let minX = Infinity
  let minY = Infinity
  let maxX = -Infinity
  let maxY = -Infinity
  for (const point of obj.getCoords()) {
    const px = vpt[0] * point.x + vpt[2] * point.y + vpt[4]
    const py = vpt[1] * point.x + vpt[3] * point.y + vpt[5]
    if (px < minX) minX = px
    if (px > maxX) maxX = px
    if (py < minY) minY = py
    if (py > maxY) maxY = py
  }

  const rect = (canvasRect ??= canvas.upperCanvasEl.getBoundingClientRect())
  if (maxX < 0 || maxY < 0 || minX > rect.width || minY > rect.height) return setShown(false)

  const size = (menuSize ??= { width: el.offsetWidth, height: el.offsetHeight })
  const ruler = canvas.rulerInstance
  const inset = ruler?.enabled ? ruler.options.ruleSize : 0

  // Above the element, below it when there is no room, else pinned to the top
  const minTop = rect.top + inset + EDGE
  const maxTop = Math.max(minTop, rect.bottom - size.height - EDGE)
  let top = rect.top + minY - size.height - GAP_ABOVE
  if (top < minTop) {
    const below = rect.top + maxY + GAP_BELOW
    top = below <= maxTop ? below : minTop
  }
  const minLeft = rect.left + inset + EDGE
  const maxLeft = Math.max(minLeft, rect.right - size.width - EDGE)
  const left = Math.min(Math.max(rect.left + (minX + maxX) / 2 - size.width / 2, minLeft), maxLeft)

  const nextX = Math.round(left)
  const nextY = Math.round(Math.min(top, maxTop))
  if (nextX !== x || nextY !== y) {
    x = nextX
    y = nextY
    el.style.transform = `translate3d(${nextX}px, ${nextY}px, 0)`
  }
  setShown(true)
}

const schedulePlace = () => {
  if (!frame) frame = requestAnimationFrame(place)
}

// ─── Canvas events: only listened to while something is selected ───

const onTransformStart = () => {
  if (transforming) return
  transforming = true
  setShown(false)
}

const onTransformEnd = () => {
  if (!transforming) return
  transforming = false
  schedulePlace()
}

const onChanged = () => {
  version.value++
  schedulePlace()
}

const canvasHandlers: Record<string, (...args: any[]) => void> = {
  'after:render': schedulePlace,
  'object:moving': onTransformStart,
  'object:scaling': onTransformStart,
  'object:rotating': onTransformStart,
  'object:resizing': onTransformStart,
  'object:skewing': onTransformStart,
  'mouse:up': onTransformEnd,
  'object:modified': onChanged,
  'text:editing:entered': onChanged,
  'text:editing:exited': onChanged,
}
// Tables report cell selection and structure changes on the object itself
const OBJECT_EVENTS = ['table:selection', 'table:changed']

const canvasObserver = new ResizeObserver(() => {
  canvasRect = null
  schedulePlace()
})
const menuObserver = new ResizeObserver(() => {
  menuSize = null
  schedulePlace()
})

const attach = (canvas: FabricCanvas | null) => {
  if (canvas === attached) return
  if (attached) {
    attached.off(canvasHandlers as any)
    canvasObserver.disconnect()
  }
  attached = canvas
  canvasRect = null
  if (!canvas) return
  canvas.on(canvasHandlers as any)
  canvasObserver.observe(canvas.upperCanvasEl)
}

const isMenuTarget = (obj: FabricObject) => {
  const o = obj as any
  if (!obj.canvas || WorkSpaceCommonType.includes(o.id)) return false
  const name = String(o.name || obj.type || '').toLowerCase()
  return name !== ElementNames.REFERENCELINE && String(obj.type).toLowerCase() !== ElementNames.REFERENCELINE
}

const setTarget = (next: FabricObject | null) => {
  const previous = target.value
  if (next === previous) return
  OBJECT_EVENTS.forEach((name) => (previous as any)?.off(name, onChanged))
  OBJECT_EVENTS.forEach((name) => (next as any)?.on(name, onChanged))
  target.value = next
  transforming = false
  // Shown again once placed, so the new menu never appears at the old spot
  setShown(false)
}

watch(
  () => toRaw(canvasObject.value) as FabricObject | undefined,
  (obj) => {
    // Record color changes still waiting on the previous element
    flush()
    const next = obj && isMenuTarget(obj) ? obj : null
    setTarget(next)
    attach((next?.canvas as FabricCanvas | undefined) ?? null)
    version.value++
    schedulePlace()
  },
  { immediate: true },
)

// New items, new size
watch(items, () => {
  menuSize = null
  schedulePlace()
}, { flush: 'post' })

const onWindowResize = () => {
  canvasRect = null
  schedulePlace()
}

onMounted(() => {
  if (menuEl.value) menuObserver.observe(menuEl.value)
  window.addEventListener('resize', onWindowResize)
  schedulePlace()
})

onBeforeUnmount(() => {
  flush()
  setTarget(null)
  attach(null)
  menuObserver.disconnect()
  window.removeEventListener('resize', onWindowResize)
  if (frame) cancelAnimationFrame(frame)
})
</script>

<style scoped>
.bubble-menu {
  will-change: transform;
  contain: layout style;
  transition: opacity 120ms ease-out;
}

.bubble-menu--hidden {
  visibility: hidden;
  opacity: 0;
  transition: none;
}
</style>
