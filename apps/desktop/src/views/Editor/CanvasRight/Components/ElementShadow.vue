<template>
  <!--
    Effects, like Figma's: one list of everything applied to the element
    (drop shadows, and for images the pixel effects: halftone, pixelize ...).
    + adds a drop shadow (for images it offers every effect); each entry opens
    its settings in a popover, and can be hidden or removed.
  -->
  <PanelSection v-if="element" title="Effects" :empty="rows.length === 0" @add="onHeaderAdd">
    <template #actions>
      <DropdownMenu v-if="isImage" v-model:open="addMenuOpen">
        <DropdownMenuTrigger as-child>
          <button type="button" :class="ICON_BUTTON_CLASS" title="Add effect" aria-label="Add effect"><Plus /></button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" class="max-h-[360px] w-44 overflow-y-auto">
          <DropdownMenuItem class="gap-2 text-xs text-prop-select" :disabled="!canAddShadow" @select="addShadow">
            <DropShadowIcon class="h-3.5 w-3.5 text-muted-foreground" />Drop shadow
          </DropdownMenuItem>
          <DropdownMenuSeparator />
          <DropdownMenuItem
            v-for="option in IMAGE_EFFECT_OPTIONS"
            :key="option.type"
            class="gap-2 text-xs text-prop-select"
            :disabled="imageEffects.usedTypes.value.has(option.type)"
            @select="imageEffects.add(option.type)"
          >
            <component :is="IMAGE_EFFECT_ICONS[option.type]" class="h-3.5 w-3.5 text-muted-foreground" />{{ option.name }}
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
      <PropIconButton v-else-if="canAddShadow" label="Add drop shadow" @click="addShadow"><Plus /></PropIconButton>
    </template>

    <PropLayerRow
      v-for="row in rows"
      :key="row.key"
      :name="row.name.toLowerCase()"
      :visible="row.visible"
      @toggle="toggleRow(row)"
      @remove="removeRow(row)"
    >
      <Popover>
        <PopoverTrigger as-child>
          <button
            type="button"
            class="flex h-6 min-w-0 flex-1 items-center gap-1.5 rounded-[5px] border border-transparent bg-prop-box pl-[3px] pr-2 text-left text-[11px] text-prop-value transition-colors hover:border-prop-border data-[state=open]:border-prop-border-strong"
            :aria-label="`${row.name} settings`"
          >
            <span class="flex h-[18px] w-[18px] shrink-0 items-center justify-center rounded-[4px] bg-prop-segment text-prop-icon shadow-[inset_0_0_0_1px_hsl(var(--prop-border))] [&_svg]:h-3 [&_svg]:w-3 [&_svg]:stroke-[1.5]">
              <DropShadowIcon v-if="row.kind !== 'image'" />
              <component :is="IMAGE_EFFECT_ICONS[row.effect.type]" v-else />
            </span>
            <span class="min-w-0 flex-1 truncate">{{ row.name }}</span>
            <span v-if="row.kind === 'image' && imageEffects.processing.value" class="text-[10px] text-prop-dim">…</span>
          </button>
        </PopoverTrigger>

        <!-- Wider than the 240px default: the Color field (swatch, hex, 54px opacity) needs ~130px to show a full hex -->
        <PropPopover :title="row.name" :width="272">
          <template v-if="isImage" #header>
            <PropSelect
              class="max-w-[150px]"
              aria-label="Effect type"
              :model-value="row.kind === 'image' ? row.effect.type : 'shadow'"
              :options="typeOptionsFor(row)"
              @update:model-value="(type) => retypeRow(row, String(type))"
            />
          </template>

          <div v-if="row.kind !== 'image'" :class="POPOVER_SECTION_CLASS">
            <PropRow label="Color">
              <PropColor label="Shadow color" alpha :model-value="row.color" @update:model-value="(color) => updateShadow(row, { color })" />
            </PropRow>
            <PropRow label="Offset">
              <PropNumber prefix="X" title="Horizontal offset" :min="-500" :max="500" :model-value="row.offsetX" @update:model-value="(offsetX) => updateShadow(row, { offsetX })" />
              <PropNumber prefix="Y" title="Vertical offset" :min="-500" :max="500" :model-value="row.offsetY" @update:model-value="(offsetY) => updateShadow(row, { offsetY })" />
            </PropRow>
            <PropRow label="Blur">
              <PropNumber :icon="BlurIcon" title="Blur" :min="0" :max="500" :model-value="row.blur" @update:model-value="(blur) => updateShadow(row, { blur })" />
            </PropRow>
          </div>

          <div v-else :class="POPOVER_SECTION_CLASS">
            <ImageEffectSettings :effect="row.effect" @commit="imageEffects.apply()" />
          </div>
        </PropPopover>
      </Popover>
    </PropLayerRow>
  </PanelSection>
</template>

<script lang="ts" setup>
import { computed, ref } from 'vue'
import { Shadow } from 'fabric'
import { Plus } from 'lucide-vue-next'
import { Popover, PopoverTrigger } from '@/components/ui/popover'
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import {
  PanelSection, PropRow, PropNumber, PropColor, PropSelect, PropIconButton, PropPopover, PropLayerRow,
  BlurIcon, DropShadowIcon, IMAGE_EFFECT_ICONS, ICON_BUTTON_CLASS, POPOVER_SECTION_CLASS,
} from '@/components/PropertyPanel'
import { IMAGE_EFFECTS } from '@/configs/imageEffects'
import type { ImageEffect, ImageEffectType } from '@/types/imageEffects'
import type { EffectItem } from '@/types/common'
import {
  EFFECT_SHADOW, supportsPaintLayer, isPaintHidden, hiddenPaint, hidePaint, showPaint, dropHiddenPaint,
} from '@/extension/effects/paintLayers'
import { useLayerElement, newShadowLayer } from './layers'
import useImageEffects from './useImageEffects'
import ImageEffectSettings from './ImageEffectSettings.vue'

defineProps<{ hasShadow?: boolean }>()

type ShadowValues = { color: string; offsetX: number; offsetY: number; blur: number }
type Row =
  | ({ key: string; kind: 'shadow'; name: string; visible: boolean } & ShadowValues)
  | ({ key: string; kind: 'shadow-layer'; name: string; visible: boolean; layer: EffectItem } & ShadowValues)
  | { key: string; kind: 'image'; name: string; visible: boolean; index: number; effect: ImageEffect }

const DEFAULT_SHADOW: ShadowValues = { color: 'rgba(0, 0, 0, 0.25)', offsetX: 0, offsetY: 4, blur: 4 }
const IMAGE_EFFECT_OPTIONS = IMAGE_EFFECTS.map((effect) => ({ type: effect.type, name: effect.name }))

const { element, live, layersOf, redraw, addLayer, updateLayer, removeLayer } = useLayerElement()
const imageEffects = useImageEffects()
const addMenuOpen = ref(false)

const isImage = computed(() => !!imageEffects.image.value)

// ─── The element's own shadow ───

const ownShadowHidden = computed(() => isPaintHidden(element.value, 'shadow'))
const ownShadow = computed<ShadowValues | null>(() => {
  // `live` holds the scaled values while a text is being resized
  const source = (ownShadowHidden.value
    ? live.value.hiddenPaints?.shadow ?? hiddenPaint(element.value, 'shadow')
    : live.value.shadow ?? element.value?.shadow) as Partial<ShadowValues> | null | undefined
  if (!source) return null
  return {
    color: typeof source.color === 'string' ? source.color : DEFAULT_SHADOW.color,
    offsetX: Number(source.offsetX) || 0,
    offsetY: Number(source.offsetY) || 0,
    blur: Number(source.blur) || 0,
  }
})

const canStackShadows = computed(() => supportsPaintLayer(element.value, 'shadow'))
const canAddShadow = computed(() => !ownShadow.value || canStackShadows.value)

const rows = computed<Row[]>(() => {
  const list: Row[] = []
  if (ownShadow.value) {
    list.push({ key: 'own-shadow', kind: 'shadow', name: 'Drop shadow', visible: !ownShadowHidden.value, ...ownShadow.value })
  }
  for (const layer of layersOf(EFFECT_SHADOW)) {
    list.push({
      key: layer.id,
      kind: 'shadow-layer',
      name: 'Drop shadow',
      visible: layer.visible !== false,
      layer,
      color: layer.shadowColor || DEFAULT_SHADOW.color,
      offsetX: layer.offsetX ?? 0,
      offsetY: layer.offsetY ?? 0,
      blur: layer.blur ?? 0,
    })
  }
  imageEffects.effects.value.forEach((effect, index) => {
    list.push({ key: `image-${effect.type}`, kind: 'image', name: imageEffects.nameOf(effect.type), visible: effect.enabled !== false, index, effect })
  })
  return list
})

// ─── Adding ───

const addShadow = () => {
  const target = element.value
  if (!target) return
  if (!ownShadow.value) {
    target.set({ shadow: new Shadow(DEFAULT_SHADOW) })
    redraw()
  } else if (canStackShadows.value) {
    addLayer(newShadowLayer())
  }
}

const onHeaderAdd = () => {
  if (isImage.value) addMenuOpen.value = true
  else addShadow()
}

// ─── Editing a row ───

const updateShadow = async (row: Row, patch: Partial<ShadowValues>) => {
  const target = element.value
  if (!target || row.kind === 'image') return
  const next = { color: row.color, offsetX: row.offsetX, offsetY: row.offsetY, blur: row.blur, ...patch }
  if (row.kind === 'shadow-layer') {
    updateLayer(row.layer.id, { shadowColor: next.color, offsetX: next.offsetX, offsetY: next.offsetY, blur: next.blur })
    return
  }
  // Editing a hidden shadow shows it again
  if (ownShadowHidden.value) await showPaint(target, 'shadow')
  target.set({ shadow: new Shadow(next) })
  redraw()
}

const toggleRow = async (row: Row) => {
  const target = element.value
  if (!target) return
  if (row.kind === 'image') return imageEffects.toggle(row.index)
  if (row.kind === 'shadow-layer') return updateLayer(row.layer.id, { visible: !row.visible })
  if (ownShadowHidden.value) await showPaint(target, 'shadow')
  else hidePaint(target, 'shadow')
  redraw()
}

const removeRow = (row: Row) => {
  const target = element.value
  if (!target) return
  if (row.kind === 'image') return imageEffects.remove(row.index)
  if (row.kind === 'shadow-layer') return removeLayer(row.layer.id)
  dropHiddenPaint(target, 'shadow')
  target.set({ shadow: null })
  redraw()
}

// ─── Changing an entry's type (images: a shadow or one of the pixel effects) ───

const typeOptionsFor = (row: Row) => {
  const current = row.kind === 'image' ? row.effect.type : null
  return [
    { label: 'Drop shadow', value: 'shadow' },
    ...IMAGE_EFFECT_OPTIONS
      .filter((option) => option.type === current || !imageEffects.usedTypes.value.has(option.type))
      .map((option) => ({ label: option.name, value: option.type })),
  ]
}

const retypeRow = (row: Row, type: string) => {
  if (row.kind === 'image') {
    if (type === 'shadow') {
      imageEffects.remove(row.index)
      addShadow()
    } else {
      imageEffects.retype(row.index, type as ImageEffectType)
    }
    return
  }
  if (type === 'shadow') return
  removeRow(row)
  imageEffects.add(type as ImageEffectType)
}
</script>
