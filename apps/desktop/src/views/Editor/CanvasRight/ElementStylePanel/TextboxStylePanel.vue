<template>
  <div class="text-style-panel">
    <ElementPosition/>
    <ElementOpacity />

    <!-- Typography, like Figma's: font, weight and size, spacing, alignment; the rest in "Type details" -->
    <PanelSection title="Typography">
      <template #actions>
        <Popover v-model:open="isEmojiPickerOpen">
          <PopoverTrigger as-child>
            <button type="button" :class="ICON_BUTTON_CLASS" title="Insert emoji" aria-label="Insert emoji">
              <Smile />
            </button>
          </PopoverTrigger>
          <PopoverContent class="w-[340px] p-0" align="end" side="left">
            <EmojiPicker @select="onEmojiSelect" />
          </PopoverContent>
        </Popover>
        <Popover>
          <PopoverTrigger as-child>
            <button type="button" :class="ICON_BUTTON_CLASS" title="Type details" aria-label="Type details"><SlidersHorizontal /></button>
          </PopoverTrigger>
          <PropPopover title="Type details" :width="264">
            <!-- Character -->
            <div :class="POPOVER_SECTION_CLASS">
              <PropRow v-if="richTextbox" label="Case">
                <div :class="SEGMENTED_CLASS" class="flex-1">
                  <button type="button" :class="SEGMENT_CLASS" title="UPPERCASE" @click="rich.changeCase('upper')">AG</button>
                  <button type="button" :class="SEGMENT_CLASS" title="lowercase" @click="rich.changeCase('lower')">ag</button>
                  <button type="button" :class="SEGMENT_CLASS" title="Title Case" @click="rich.changeCase('title')">Ag</button>
                  <button type="button" :class="SEGMENT_CLASS" title="Sentence case" @click="rich.changeCase('sentence')">Aa.</button>
                </div>
              </PropRow>
              <PropRow v-if="richTextbox" label="Position">
                <div :class="SEGMENTED_CLASS" class="flex-1">
                  <button type="button" :class="SEGMENT_CLASS" title="Normal" :data-active="!richState?.script || undefined" @click="richState?.script && rich.toggleScript(richState.script)"><Minus /></button>
                  <button type="button" :class="SEGMENT_CLASS" title="Superscript (Ctrl+.)" :data-active="richState?.script === 'super' || undefined" @click="rich.toggleScript('super')"><Superscript /></button>
                  <button type="button" :class="SEGMENT_CLASS" title="Subscript (Ctrl+,)" :data-active="richState?.script === 'sub' || undefined" @click="rich.toggleScript('sub')"><Subscript /></button>
                </div>
              </PropRow>
              <PropRow v-if="richTextbox" label="Overline">
                <span class="flex-1" />
                <Switch :class="SMALL_SWITCH_CLASS" :checked="!!richState?.overline" aria-label="Overline" @update:checked="rich.toggleOverline()" />
              </PropRow>
              <PropRow label="Highlight">
                <PropColor label="Highlight color" alpha :model-value="elementBackgrounColor" @update:model-value="updateBackgroundColor" />
              </PropRow>
            </div>

            <!-- Paragraph and frame (rich text boxes) -->
            <div v-if="richTextbox" :class="POPOVER_SECTION_CLASS">
              <PropRow label="List style">
                <div :class="SEGMENTED_CLASS" class="flex-1">
                  <button type="button" :class="SEGMENT_CLASS" title="No list" :data-active="!richState?.list || undefined" @click="richState?.list && rich.toggleList(richState.list.type)"><Minus /></button>
                  <button type="button" :class="SEGMENT_CLASS" title="Bulleted list (Ctrl+Shift+8)" :data-active="richState?.list?.type === 'bullet' || undefined" @click="rich.toggleList('bullet')"><List /></button>
                  <button type="button" :class="SEGMENT_CLASS" title="Numbered list (Ctrl+Shift+7)" :data-active="richState?.list?.type === 'number' || undefined" @click="rich.toggleList('number')"><ListOrdered /></button>
                </div>
              </PropRow>
              <PropRow v-if="richState?.list" label="Marker">
                <PropSelect
                  aria-label="List marker"
                  :model-value="richState.list.style"
                  :options="listStyleOptions"
                  @update:model-value="(style) => style && rich.toggleList(richState!.list!.type, style as any)"
                />
              </PropRow>
              <PropRow label="Indent">
                <div :class="SEGMENTED_CLASS" class="flex-1">
                  <button type="button" :class="SEGMENT_CLASS" title="Decrease indent (Shift+Tab in a list)" @click="rich.indent(-1)"><IndentDecrease /></button>
                  <button type="button" :class="SEGMENT_CLASS" title="Increase indent (Tab in a list)" @click="rich.indent(1)"><IndentIncrease /></button>
                </div>
              </PropRow>
              <PropRow label="Resizing">
                <PropSelect
                  aria-label="Resizing"
                  :model-value="frame.autoFit"
                  :options="AUTO_FIT_OPTIONS"
                  @update:model-value="(value) => rich.setAutoFit(value as AutoFitMode)"
                />
              </PropRow>
              <PropRow label="Columns">
                <PropNumber title="Columns" :min="1" :max="MAX_COLUMNS" :precision="0" :model-value="frame.columns" @commit="(value) => rich.setColumns(Math.round(value))" />
              </PropRow>
              <PropRow v-if="frame.columns > 1" label="Column gap">
                <PropNumber title="Column gap" :min="0" :max="500" :precision="0" :model-value="frame.columnGap" @commit="(value) => rich.setColumnGap(Math.round(value))" />
              </PropRow>
            </div>

            <!-- Shape of the text -->
            <div :class="POPOVER_SECTION_CLASS">
              <PropRow label="Text path">
                <div :class="SEGMENTED_CLASS" class="flex-1">
                  <button type="button" :class="SEGMENT_CLASS" :data-active="!isArcText || undefined" @click="isArcText && handleElementDeformation()">Straight</button>
                  <button type="button" :class="SEGMENT_CLASS" title="Set the text along an arc" :data-active="isArcText || undefined" @click="!isArcText && handleElementDeformation()">Arc</button>
                </div>
              </PropRow>
              <button type="button" :class="TEXT_BUTTON_CLASS" class="w-full" title="Convert the text to a vector shape" @click="handleElementVector">
                <Spline /><span>Convert to vector</span>
              </button>
            </div>
          </PropPopover>
        </Popover>
      </template>

      <PropRow>
        <VirtualizedFontSelect
          v-model="elementFontFamily"
          class="min-w-0 flex-1"
          :trigger-class="FIELD_TRIGGER_CLASS"
          :variant="currentFontVariant"
          @update:model-value="(val) => val && handleElementFontFamily(val)"
        />
        <template #trailing><span class="w-6" /></template>
      </PropRow>
      <!-- Both Typography rows share one grid, so their middle gap lines up -->
      <PropRow>
        <div class="grid min-w-0 flex-1 grid-cols-2 gap-2">
        <PropSelect
          v-if="availableFontWeights.length > 1"
          aria-label="Font weight"
          :model-value="getCurrentFontWeight()"
          :options="availableFontWeights"
          @update:model-value="(val) => val && handleElementFontWeight(String(val))"
        />
        <span v-else class="flex h-6 min-w-0 flex-1 items-center rounded-[5px] border border-prop-border px-2 text-[11px] text-prop-label">Regular</span>
        <PropNumber
          :icon="ALargeSmall"
          title="Font size"
          :min="1"
          :max="2000"
          :precision="0"
          :options="FontSizeLibs"
          :model-value="shownFontSize"
          @update:model-value="(val) => handleElementFontSize(String(Math.round(val)))"
        />
        </div>
        <template #trailing><span class="w-6" /></template>
      </PropRow>
      <PropRow>
        <div class="grid min-w-0 flex-1 grid-cols-2 gap-2">
        <PropField label="Line height">
          <PropNumber
            :icon="LineHeightIcon"
            title="Line height"
            :min="0.1"
            :max="10"
            :step="0.1"
            :drag-step="0.02"
            :precision="2"
            :options="LineHeightLibs"
            :model-value="handleElement.lineHeight"
            @update:model-value="(num) => { if (!richTextbox) handleElement.lineHeight = num; changeLineHeight(num) }"
          />
        </PropField>
        <PropField label="Letter spacing">
          <PropNumber
            :icon="LetterSpacingIcon"
            title="Letter spacing"
            :min="-500"
            :max="2000"
            :precision="0"
            :options="CharSpaceLibs"
            :model-value="handleElement.charSpacing"
            @update:model-value="(num) => { handleElement.charSpacing = Math.round(num); changeCharSpacing(Math.round(num)) }"
          />
        </PropField>
        </div>
        <template #trailing><span class="w-6" /></template>
      </PropRow>

      <PropRow label="Alignment">
        <div v-if="richTextbox && richState" :class="ICON_GROUP_CLASS">
          <PropIconButton label="Align left (Ctrl+Shift+L)" :active="richState.align === 'left'" @click="rich.setAlign('left')"><AlignLeft /></PropIconButton>
          <PropIconButton label="Center (Ctrl+Shift+E)" :active="richState.align === 'center'" @click="rich.setAlign('center')"><AlignCenter /></PropIconButton>
          <PropIconButton label="Align right (Ctrl+Shift+R)" :active="richState.align === 'right'" @click="rich.setAlign('right')"><AlignRight /></PropIconButton>
          <PropIconButton label="Justify (Ctrl+Shift+J)" :active="richState.align === 'justify'" @click="rich.setAlign('justify')"><AlignJustify /></PropIconButton>
        </div>
        <div v-else :class="ICON_GROUP_CLASS">
          <PropIconButton label="Align left" :active="isAlign('justify-left')" @click="handleTextAlign('justify-left')"><AlignLeft /></PropIconButton>
          <PropIconButton label="Align center" :active="isAlign('justify-center')" @click="handleTextAlign('justify-center')"><AlignCenter /></PropIconButton>
          <PropIconButton label="Align right" :active="isAlign('justify-right')" @click="handleTextAlign('justify-right')"><AlignRight /></PropIconButton>
          <PropIconButton label="Justify" :active="isAlign('justify')" @click="handleTextAlign('justify')"><AlignJustify /></PropIconButton>
        </div>
        <div v-if="richTextbox" :class="ICON_GROUP_CLASS">
          <PropIconButton label="Align top" :active="frame.verticalAlign === 'top'" @click="rich.setVerticalAlign('top')"><AlignVerticalJustifyStart /></PropIconButton>
          <PropIconButton label="Align middle" :active="frame.verticalAlign === 'middle'" @click="rich.setVerticalAlign('middle')"><AlignVerticalJustifyCenter /></PropIconButton>
          <PropIconButton label="Align bottom" :active="frame.verticalAlign === 'bottom'" @click="rich.setVerticalAlign('bottom')"><AlignVerticalJustifyEnd /></PropIconButton>
        </div>
        <span v-else class="flex-1" />
        <template #trailing><span class="w-6" /></template>
      </PropRow>

      <PropRow label="Style">
        <div :class="ICON_GROUP_CLASS">
          <PropIconButton label="Bold (Ctrl+B)" :active="!!hasFontWeight" @click="handleElementBlod()"><Bold /></PropIconButton>
          <PropIconButton label="Italic (Ctrl+I)" :active="!!hasFontStyle" @click="handleElementItalic()"><Italic /></PropIconButton>
          <PropIconButton label="Underline (Ctrl+U)" :active="!!hasUnderline" @click="handleElementUnderline()"><Underline /></PropIconButton>
          <PropIconButton label="Strikethrough (Ctrl+Shift+X)" :active="!!hasLinethrough" @click="handleElementLinethrough()"><Strikethrough /></PropIconButton>
        </div>
        <div v-if="richTextbox" :class="ICON_GROUP_CLASS">
          <Popover v-model:open="linkEditorOpen">
            <PopoverTrigger as-child>
              <button
                type="button"
                :class="ICON_BUTTON_CLASS"
                :data-active="richState?.link ? true : undefined"
                title="Link (Ctrl+K)"
                aria-label="Link"
              >
                <Link2 />
              </button>
            </PopoverTrigger>
            <PopoverContent side="left" align="start" class="w-72 p-3">
              <TextLinkEditor
                :current="richState?.link ?? null"
                @apply="(url) => { rich.applyLink(url); linkEditorOpen = false }"
                @remove="() => { rich.removeLink(); linkEditorOpen = false }"
                @open="rich.openCurrentLink()"
              />
            </PopoverContent>
          </Popover>
          <DropdownMenu>
            <DropdownMenuTrigger as-child>
              <button type="button" :class="ICON_BUTTON_CLASS" title="Insert field (page number, date…)" aria-label="Insert field">
                <Braces />
              </button>
            </DropdownMenuTrigger>
            <TextFieldMenu align="end" @insert="(type, format) => rich.insertField(type, format)" />
          </DropdownMenu>
          <PropIconButton label="Clear formatting (Ctrl+Backslash)" @click="rich.clearFormatting()"><RemoveFormatting /></PropIconButton>
        </div>
        <span v-else class="flex-1" />
        <template #trailing><span class="w-6" /></template>
      </PropRow>

      <PropRow v-if="isArcText" label="Arc radius">
        <PropSlider
          :model-value="(handleElement as ArcText).radius"
          :min="-1000"
          :max="1000"
          @update:model-value="changeArcRadiusFromPanel"
        />
        <template #trailing><span class="w-6" /></template>
      </PropRow>
    </PanelSection>

    <ElementFill />
    <ElementStroke />
    <ElementShadow />
    <ElementWarp />
  </div>
</template>

<script lang="ts" setup>
import { computed, ref, watch } from 'vue'
import { useMainStore, useTemplatesStore } from '@/store'
import { storeToRefs } from 'pinia'
import { IText, Textbox } from 'fabric'
import { FontSizeLibs, LineHeightLibs, CharSpaceLibs } from '@/configs/texts'
import { propertiesToInclude } from '@/configs/canvas'
import { TextboxElement } from '@/types/canvas'
import { ElementNames } from '@/types/elements'
import { toFontVariant } from '@/utils/googleFonts'
import { systemFontFile } from '@/platform/fonts'
import { fetchGoogleFontBinary } from '@/utils/googleFonts'
import { getAvailableFontWeights, getWeightName } from '@/configs/fonts'
import { nanoid } from 'nanoid'
import { ArcText } from '@/extension/object/ArcText'
import { CurvedText } from '@/extension/object/CurvedText'
import * as opentype from "opentype.js"
import ElementPosition from '../Components/ElementPosition.vue'
import ElementStroke from '../Components/ElementStroke.vue'
import ElementShadow from '../Components/ElementShadow.vue'
import ElementOpacity from '../Components/ElementOpacity.vue'
import ElementWarp from '../Components/ElementWarp.vue'
import ElementFill from '../Backgrounds/ElementFill.vue'
import TextLinkEditor from '@/components/RichText/TextLinkEditor.vue'
import TextFieldMenu from '@/components/RichText/TextFieldMenu.vue'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu'
import useRichText from '@/hooks/useRichText'
import EmojiPicker from '@/components/EmojiPicker/EmojiPicker.vue'
import useEmojiInsert from '@/hooks/useEmojiInsert'
import VirtualizedFontSelect from '@/components/VirtualizedFontSelect.vue'
import { throttledRender } from '@/utils/canvasRender'
import useHandleCreate from "@/hooks/useHandleCreate"
import useCanvas from '@/views/Canvas/useCanvas'

import {
  Popover,
  PopoverContent,
  PopoverTrigger
} from '@/components/ui/popover'
import {
  PanelSection, PropRow, PropField, PropNumber, PropSlider, PropColor, PropSelect, PropIconButton, PropPopover,
  ICON_BUTTON_CLASS, ICON_GROUP_CLASS, TEXT_BUTTON_CLASS, FIELD_TRIGGER_CLASS, SEGMENTED_CLASS, SEGMENT_CLASS,
  POPOVER_SECTION_CLASS, SMALL_SWITCH_CLASS, LineHeightIcon, LetterSpacingIcon,
} from '@/components/PropertyPanel'
import { Switch } from '@/components/ui/switch'
import { BULLET_STYLES, NUMBER_STYLES, formatNumber } from '@/extension/text/listMarkers'
import { MAX_COLUMNS, type AutoFitMode, type NumberStyle } from '@/extension/text/richTextTypes'
import { bakedFontSize } from '@/extension/effects/paintLayers'

// @lucide/vue icons
import {
  Bold,
  Italic,
  Underline,
  Strikethrough,
  AlignLeft,
  AlignCenter,
  AlignRight,
  AlignJustify,
  ALargeSmall,
  AlignVerticalJustifyStart,
  AlignVerticalJustifyCenter,
  AlignVerticalJustifyEnd,
  Spline,
  Smile,
  Braces,
  Link2,
  List,
  ListOrdered,
  IndentDecrease,
  IndentIncrease,
  Minus,
  RemoveFormatting,
  SlidersHorizontal,
  Subscript,
  Superscript,
} from '@lucide/vue'




const mainStore = useMainStore()
const templatesStore = useTemplatesStore()
const { canvasObject } = storeToRefs(mainStore)
const { createPathElement } = useHandleCreate()
const [ canvas ] = useCanvas()

// Emoji picker
const { insertEmoji } = useEmojiInsert()
const isEmojiPickerOpen = ref(false)
const onEmojiSelect = (emoji: string) => {
  insertEmoji(emoji)
  isEmojiPickerOpen.value = false
}

// KeepAlive keeps this panel updating after the selection is cleared, so read an empty object then
const handleElement = computed(() => (canvasObject.value ?? {}) as Textbox | ArcText)
// While a handle resizes the text, the size it will have when the drag ends, so the field moves with it
const shownFontSize = computed(() => bakedFontSize(handleElement.value))
const elementBackgrounColor = computed(() => {
  const element = handleElement.value
  if (element.type?.toLowerCase() === ElementNames.ARCTEXT) {
    return element.textBackgroundColor
  }
  return (element as Textbox).textBackgroundColor || element.backgroundColor
})
// Rich text boxes format the selection (or the word / next typing) while being edited
const rich = useRichText()
const { textbox: richTextbox, state: richState } = rich
const linkEditorOpen = ref(false)

const AUTO_FIT_OPTIONS = [
  { label: 'Auto height', value: 'grow' },
  { label: 'Fixed size', value: 'fixed' },
  { label: 'Shrink to fit', value: 'shrink' },
]

/** The rich text box's frame (alignment in the box, resizing, columns) */
const frame = computed(() => {
  void rich.version.value
  const tb = richTextbox.value
  return {
    verticalAlign: tb?.verticalAlign ?? 'top',
    autoFit: tb?.autoFit ?? 'grow',
    columns: tb?.columns ?? 1,
    // Grows with a handle-resize, like the font size (scaleRichMetrics bakes it on release)
    columnGap: (tb?.columnGap ?? 0) * (tb?.scaleX ?? 1),
  }
})

const listStyleOptions = computed(() => richState.value?.list?.type === 'number'
  ? NUMBER_STYLES.map((style) => ({ value: style, label: `${[1, 2, 3].map((n) => formatNumber(n, style as NumberStyle)).join('. ')}.` }))
  : BULLET_STYLES.map((style) => ({ value: style, label: `${style}  ${style}  ${style}` })))
watch(rich.linkRequest, () => {
  if (richTextbox.value && !richTextbox.value.isEditing) linkEditorOpen.value = true
})

const hasFontFamily = computed(() => handleElement.value.fontFamily)
const hasFontWeight = computed(() => {
  if (richState.value) return richState.value.bold
  const weight = handleElement.value.fontWeight
  return weight !== 'normal' && weight !== '400'
})
const hasFontStyle = computed(() => richState.value ? richState.value.italic : handleElement.value.fontStyle !== 'normal')
const hasUnderline = computed(() => richState.value ? richState.value.underline : handleElement.value.underline)
const hasLinethrough = computed(() => richState.value ? richState.value.strikethrough : handleElement.value.linethrough)
const textAlign = computed(() => handleElement.value.textAlign)
const isAlign = (value: string) => {
  // Align buttons store "justify-*" values, but new text starts as "left" / "center" / "right".
  const current = textAlign.value
  return current === value || current === value.replace('justify-', '')
}
const isArcText = computed(() => handleElement.value?.type?.toLowerCase() === ElementNames.ARCTEXT)
const elementFontFamily = ref<string>(hasFontFamily.value)
const currentFontVariant = computed(() => toFontVariant(handleElement.value.fontWeight, handleElement.value.fontStyle))
const currentCustomFont = computed(() => mainStore.customFontByFamily(handleElement.value.fontFamily))
const customFontWeightOptions = computed(() => {
  const font = currentCustomFont.value
  if (!font) return []

  const weightFlags = new Map<number, { hasNormal: boolean; hasItalic: boolean }>()
  font.variants.forEach((variant) => {
    const existing = weightFlags.get(variant.weight) || { hasNormal: false, hasItalic: false }
    if (variant.style === 'italic') {
      existing.hasItalic = true
    } else {
      existing.hasNormal = true
    }
    weightFlags.set(variant.weight, existing)
  })

  return Array.from(weightFlags.entries())
    .sort(([a], [b]) => a - b)
    .map(([weight, flags]) => {
      let label = getWeightName(String(weight))
      if (!flags.hasNormal && flags.hasItalic) {
        label += ' (italic only)'
      }
      return {
        label,
        value: String(weight),
      }
    })
})
const availableFontWeights = computed(() => {
  if (currentCustomFont.value) return customFontWeightOptions.value
  return getAvailableFontWeights(handleElement.value.fontFamily)
})

watch(hasFontFamily, (font) => {
  if (!font) return
  mainStore.ensureFontLoaded(font, currentFontVariant.value)
  elementFontFamily.value = font
}, { immediate: true })

// Modify font family. The select has already loaded the font at this point.
const handleElementFontFamily = (fontFamily: string) => {
  if (richTextbox.value) return rich.setFontFamily(fontFamily)
  if (handleElement.value.isEditing) {
    handleElement.value.setSelectionStyles({fontFamily})
  }
  else {
    templatesStore.modifedElement(handleElement.value, {fontFamily})
  }
  
  throttledRender(canvas)
}

// Modify input font size
const handleElementInputSize = (val: string) => {
  val = val.replace(/[^\d]/g, '')
  if (val) {
    templatesStore.modifedElement(handleElement.value, {fontSize: val})
  }
}

// Modify font size
const handleElementFontSize = (fontSize: string) => {
  fontSize = fontSize.replace(/[^\d]/g, '')
  if (!fontSize) return
  if (richTextbox.value) return rich.setFontSize(Number(fontSize))
  if (handleElement.value.isEditing) {
    handleElement.value.setSelectionStyles({fontSize})
  }
  else {
    templatesStore.modifedElement(handleElement.value, {fontSize})
  }
  throttledRender(canvas)
}

// Modify background color
const updateBackgroundColor = (backgroundColor: string) => {
  if (richTextbox.value) return rich.setHighlight(backgroundColor)
  const element = handleElement.value
  const changeData: Record<string, any> = {}

  if (element.type.toLowerCase() === ElementNames.ARCTEXT) {
    changeData.textBackgroundColor = backgroundColor
  }
  else {
    changeData.textBackgroundColor = backgroundColor
    changeData.backgroundColor = ''
  }

  if (element.isEditing) {
    element.setSelectionStyles(changeData)
  }
  else {
    templatesStore.modifedElement(element, changeData)
  }

  element.set({ dirty: true })
  canvas.requestRenderAll()
}

// Modify font size
const handleElementFontsize = (mode: string) => {
  if (handleElement.value.fontSize <= 6) return
  const fontSize = mode === '+' ? handleElement.value.fontSize + 1 : handleElement.value.fontSize - 1
  if (handleElement.value.isEditing) {
    handleElement.value.setSelectionStyles({fontSize})
  }
  else {
    templatesStore.modifedElement(handleElement.value, {fontSize})
  }
  canvas.renderAll()
}

// Update font bold
const handleElementBlod = async () => {
  if (richTextbox.value) return rich.toggleBold()
  const element = handleElement.value
  const fontBold = '700'
  const fontNormal = '400'

  if (element.isEditing) {
    const selectionStyles = element.getSelectionStyles()
    const hasSelection = selectionStyles.length > 0
    const selectionIsBold = hasSelection && !selectionStyles.some((style) => {
      const weight = style.fontWeight
      return weight !== fontBold && weight !== 'bold'
    })
    const elementIsBold = element.fontWeight === fontBold || element.fontWeight === 'bold'
    const shouldReset = hasSelection ? selectionIsBold : elementIsBold
    await handleElementFontWeight(shouldReset ? fontNormal : fontBold)
    return
  }

  const elementIsBold = element.fontWeight === fontBold || element.fontWeight === 'bold'
  await handleElementFontWeight(elementIsBold ? fontNormal : fontBold)
}

// Update italic
const handleElementItalic = () => {
  if (richTextbox.value) return void rich.toggleItalic()
  const fontStyle = handleElement.value.fontStyle === 'italic' ? 'normal' : 'italic'
  const currentWeight = getCurrentFontWeight()
  const variantKey = fontStyle === 'italic'
    ? (currentWeight === '400' ? 'italic' : `${currentWeight}italic`)
    : currentWeight

  mainStore.ensureFontLoaded(handleElement.value.fontFamily, variantKey as string)

  if (handleElement.value.isEditing) {
    handleElement.value.setSelectionStyles({fontStyle})
  }
  else {
    templatesStore.modifedElement(handleElement.value, {fontStyle})
  }
  
}

// Get current font weight for display
const getCurrentFontWeight = () => {
  // Weights can be stored as 'normal', 'regular', 400 or '400'; the select's options use the string ids
  const weight = String(handleElement.value.fontWeight ?? '').toLowerCase()
  if (!weight || weight === 'normal' || weight === 'regular') return '400'
  if (weight === 'bold') return '700'
  return weight
}

// Update font weight
const handleElementFontWeight = async (weight: string) => {
  if (richTextbox.value) return rich.setFontWeight(weight)
  const element = handleElement.value
  if (!element) return

  const fontFamily = element.fontFamily
  const baseVariant = weight === '400' ? 'regular' : weight
  const fontVariantToLoad = element.fontStyle === 'italic'
    ? (baseVariant === 'regular' ? 'italic' : `${baseVariant}italic`)
    : baseVariant

  // Ensure the font variant CSS is injected before waiting on the browser font loader
  mainStore.ensureFontLoaded(fontFamily, fontVariantToLoad)

  // Wait for the specific font face to finish loading to avoid fallback flashes
  if (typeof document !== 'undefined' && document.fonts?.load) {
    const fontStyle = element.fontStyle === 'italic' ? 'italic' : 'normal'
    const fontDescriptor = `${fontStyle} ${weight} 16px "${fontFamily}"`
    try {
      await document.fonts.load(fontDescriptor)
    } catch (error) {
      console.warn(`Failed to load font weight ${fontDescriptor}`, error)
    }
  }

  // Guard in case the active element changed while awaiting
  if (element !== handleElement.value) {
    canvas.requestRenderAll()
    return
  }

  if (element.isEditing) {
    element.setSelectionStyles({ fontWeight: weight })
  }
  else {
    templatesStore.modifedElement(element, { fontWeight: weight })
    const elementStyle = element.styles
    for (const line in elementStyle) {
      for (const char in elementStyle[line]) {
        (elementStyle[line][char] as TextboxElement).set({ fontWeight: weight })
      }
    }
  }

  element.set({ dirty: true })
  if (typeof element.initDimensions === 'function') {
    element.initDimensions()
  }
  element.setCoords()
  canvas.requestRenderAll()
}

// Modify strikethrough
const handleElementLinethrough = () => {
  if (richTextbox.value) return rich.toggleStrikethrough()
  if (handleElement.value.isEditing) {
    handleElement.value.setSelectionStyles({linethrough: !handleElement.value.linethrough})
  }
  else {
    templatesStore.modifedElement(handleElement.value, {linethrough: !handleElement.value.linethrough})
  }
}

// Modify underline
const handleElementUnderline = () => {
  if (richTextbox.value) return rich.toggleUnderline()
  if (handleElement.value.isEditing) {
    handleElement.value.setSelectionStyles({underline: !handleElement.value.underline})
  }
  else {
    templatesStore.modifedElement(handleElement.value, {underline: !handleElement.value.underline})
  }
}

// Modify text align
const handleTextAlign = (textAlign: string) => {
  if (handleElement.value.isEditing) {
    handleElement.value.setSelectionStyles({textAlign})
  }
  else {
    templatesStore.modifedElement(handleElement.value, {textAlign})
  }
}

const changeLineHeight = (lineHeight: number) => {
  if (richTextbox.value) return rich.setLineSpacing(lineHeight)
  if (handleElement.value.isEditing) {
    handleElement.value.setSelectionStyles({lineHeight})
  }
  else {
    templatesStore.modifedElement(handleElement.value, { lineHeight })
  }
}

const changeCharSpacing = (charSpacing: number) => {
  if (handleElement.value.isEditing) {
    handleElement.value.setSelectionStyles({charSpacing})
  }
  else {
    templatesStore.modifedElement(handleElement.value, {charSpacing})
  }
  
  canvas.renderAll()
}

const handleElementVector = async () => {
  let fontBuffer: ArrayBuffer | undefined

  try {
    fontBuffer = await fetchGoogleFontBinary(hasFontFamily.value)
  } catch (error) {
    console.warn(`Failed to fetch Google font ${hasFontFamily.value}:`, error)
  }

  if (!fontBuffer) {
    fontBuffer = await systemFontFile({
      family: hasFontFamily.value,
      weight: (handleElement.value as any).fontWeight,
      italic: (handleElement.value as any).fontStyle === 'italic',
    })
  }

  if (!fontBuffer) return

  const fontElement = opentype.parse(fontBuffer)
  const path = fontElement.getPath(handleElement.value.text, 0, 0, handleElement.value.fontSize);
  createPathElement(path.toPathData(2), handleElement.value.left, handleElement.value.top)
  canvas.remove(handleElement.value)
  canvas.renderAll()
}

const handleElementDeformation = () => {
  const options = (handleElement.value as any).toObject(propertiesToInclude as any[]) as any
  options.originType = options.type
  delete options.type
  options.id = nanoid(10)
  let text
  if (handleElement.value.type.toLowerCase() === ElementNames.ARCTEXT) {
    text = new IText(options.text, options)
  } else {
    text = new ArcText(options.text, options)
  }
  canvas.add(text)
  handleElement.value.set({visible: false})
  templatesStore.addElement(text)
  canvas.setActiveObject(text)
  canvas.renderAll()
}

// Avoid the zero deadzone where curvature becomes infinite
const changeArcRadiusFromPanel = (value: number) => {
  let radius = value
  if (Math.abs(radius) < 66) radius = radius >= 0 ? 66 : -66
  ;(handleElement.value as ArcText).radius = radius
  changeArcTextRadius(radius)
}

const changeArcTextRadius = (val: number) => {
  (handleElement.value as ArcText).setRadius(val)
  templatesStore.modifedElement(handleElement.value, { radius: val })
}


</script>

<style scoped>
.text-style-panel {
  user-select: none;
}
</style>
