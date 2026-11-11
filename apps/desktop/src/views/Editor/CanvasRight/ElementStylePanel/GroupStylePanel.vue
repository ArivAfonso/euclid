<template>
  <div class="group-style-panel">
    <ElementPosition/>
    <!-- A multi-selection is temporary: its own opacity would be lost on deselect -->
    <ElementOpacity v-if="!isActiveSelection" />

    <!-- Applied to every element in the group -->
    <PanelSection title="Fill">
      <PropRow>
        <PropColor label="Fill color" alpha :model-value="fillColor" @update:model-value="updateFillColor" />
        <template #trailing><span class="w-6" /></template>
      </PropRow>
    </PanelSection>

    <PanelSection title="Stroke">
      <PropRow>
        <PropColor label="Stroke color" :model-value="outlineColor || '#000000'" @update:model-value="updateOutlineColor">
          <template #end>
            <PropNumber
              :icon="StrokeWeightIcon"
              title="Stroke weight"
              class="w-[60px] flex-none rounded-none border-0 bg-transparent px-1.5 hover:border-0 focus-within:bg-transparent"
              :min="0"
              :max="200"
              :model-value="outlineWidth"
              @update:model-value="(val) => { outlineWidth = val; changeOutlineWidth() }"
            />
          </template>
        </PropColor>
        <template #trailing><span class="w-6" /></template>
      </PropRow>
      <PropRow label="Style">
        <PropSelect
          aria-label="Stroke style"
          :model-value="outlineStyle"
          :options="STYLE_OPTIONS"
          @update:model-value="(val) => changeOutlineStyle(Number(val))"
        />
        <span class="flex-1" />
        <template #trailing><span class="w-6" /></template>
      </PropRow>
    </PanelSection>

    <!-- Text inside the group -->
    <PanelSection v-if="hasTextbox && handleTextboxElement" title="Typography">
      <PropRow>
        <VirtualizedFontSelect
          v-model="handleTextboxElement.fontFamily"
          class="min-w-0 flex-1"
          :trigger-class="FIELD_TRIGGER_CLASS"
          @update:model-value="changeFontFamily"
        />
        <PropNumber
          class="w-[88px] flex-none"
          :icon="ALargeSmall"
          title="Font size"
          :min="1"
          :max="2000"
          :precision="0"
          :options="FontSizeLibs"
          :model-value="handleTextboxElement.fontSize"
          @update:model-value="(val) => changeFontSize(Math.round(val))"
        />
      </PropRow>
      <PropRow>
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
            :model-value="handleTextboxElement.lineHeight"
            @update:model-value="changeLineHeight"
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
            :model-value="handleTextboxElement.charSpacing"
            @update:model-value="(val) => changeCharSpacing(Math.round(val))"
          />
        </PropField>
      </PropRow>
      <PropRow label="Style">
        <div :class="ICON_GROUP_CLASS">
          <PropIconButton label="Bold" :active="!!hasFontWeight" @click="handleElementBold()"><Bold /></PropIconButton>
          <PropIconButton label="Italic" :active="!!hasFontStyle" @click="handleElementItalic()"><Italic /></PropIconButton>
          <PropIconButton label="Underline" :active="!!hasUnderline" @click="handleElementUnderline()"><Underline /></PropIconButton>
          <PropIconButton label="Strikethrough" :active="!!hasLinethrough" @click="handleElementLinethrough()"><Strikethrough /></PropIconButton>
        </div>
        <div :class="ICON_GROUP_CLASS">
          <PropIconButton label="Align left" :active="isAlign('left')" @click="updateTextAlign('left')"><AlignLeft /></PropIconButton>
          <PropIconButton label="Align center" :active="isAlign('center')" @click="updateTextAlign('center')"><AlignCenter /></PropIconButton>
          <PropIconButton label="Align right" :active="isAlign('right')" @click="updateTextAlign('right')"><AlignRight /></PropIconButton>
        </div>
      </PropRow>
      <PropRow>
        <PropField label="Text color">
          <PropColor label="Text color" :model-value="fontColor" @update:model-value="updateFontColor" />
        </PropField>
        <PropField label="Highlight">
          <PropColor label="Highlight color" :model-value="backgroundColor" @update:model-value="updateBackgroundColor" />
        </PropField>
      </PropRow>
    </PanelSection>

    <ElementShadow v-if="!isActiveSelection" />
  </div>
</template>

<script lang="ts" setup>
import { computed, ref, watch } from 'vue'
import { storeToRefs } from 'pinia'
import { useMainStore } from '@/store'
import { FontSizeLibs, LineHeightLibs, CharSpaceLibs } from '@/configs/texts'
import { ElementNames } from '@/types/elements'
import { CanvasElement, GroupElement, ImageElement, PathElement, TextboxElement } from '@/types/canvas'
import type { ActiveSelection } from 'fabric'
import ElementPosition from '../Components/ElementPosition.vue'
import ElementShadow from '../Components/ElementShadow.vue'
import ElementOpacity from '../Components/ElementOpacity.vue'
import VirtualizedFontSelect from '@/components/VirtualizedFontSelect.vue'
import useCanvas from '@/views/Canvas/useCanvas'
import {
  PanelSection, PropRow, PropField, PropNumber, PropColor, PropSelect, PropIconButton, ICON_GROUP_CLASS, FIELD_TRIGGER_CLASS,
  StrokeWeightIcon, LineHeightIcon, LetterSpacingIcon,
} from '@/components/PropertyPanel'
import {
  AlignCenter, AlignLeft, AlignRight, ALargeSmall, Bold, Italic, Strikethrough, Underline,
} from 'lucide-vue-next'

const STYLE_OPTIONS = [
  { label: 'Solid', value: 0 },
  { label: 'Dashed', value: 1 },
]
import useHistorySnapshot from '@/hooks/useHistorySnapshot'

const mainStore = useMainStore()
const { canvasObject } = storeToRefs(mainStore)
const [ canvas ] = useCanvas()
const { addHistorySnapshot } = useHistorySnapshot()

type GroupLikeElement = GroupElement | ActiveSelection

const handleGroupElement = computed<GroupLikeElement | undefined>(() => {
  const element = canvasObject.value
  if (!element) return undefined
  const normalizedType = ((element.name ?? element.type) ?? '').toString().toLowerCase()
  if (normalizedType !== ElementNames.GROUP && normalizedType !== ElementNames.ACTIVE) return undefined
  return element as GroupLikeElement
})
const handleTextboxElement = computed(() => {
  if (!handleGroupElement.value) return
  if (!handleGroupElement.value._objects) return
  const textboxElements = handleGroupElement.value._objects.filter(obj => obj.type === ElementNames.TEXTBOX)
  return textboxElements[0] as TextboxElement
})
const handleOutlineElement = computed(() => {
  if (!handleGroupElement.value) return
  if (!handleGroupElement.value._objects) return
  const outlineElements = handleGroupElement.value._objects.filter(obj => obj.type === ElementNames.IMAGE || obj.type === ElementNames.PATH)
  return outlineElements[0] as ImageElement | PathElement
})
const hasTextbox = computed(() => handleTextboxElement.value ? true : false)
const isActiveSelection = computed(() => {
  const element = canvasObject.value
  return ((element?.name ?? element?.type) ?? '').toString().toLowerCase() === ElementNames.ACTIVE
})

const fillColor = ref('#fff')
const outlineColor = ref('#fff')
const fontColor = ref('#fff')
const backgroundColor = ref('#fff')

const outlineStyle = ref(0)
const outlineWidth = ref(0)

// Initialize values when element changes
watch(
  () => handleGroupElement.value,
  (element) => {
    if (!element) return
    
    // Initialize fill color from first element
    if (element._objects && element._objects.length > 0) {
      const firstObj = element._objects[0] as CanvasElement
      fillColor.value = (firstObj.fill as string) || '#fff'
    }
    
    // Initialize outline values
    if (handleOutlineElement.value) {
      outlineColor.value = (handleOutlineElement.value.stroke as string) || '#000'
      outlineWidth.value = handleOutlineElement.value.strokeWidth || 0
    }
    
    // Initialize text colors
    if (handleTextboxElement.value) {
      fontColor.value = (handleTextboxElement.value.fill as string) || '#000'
      backgroundColor.value = handleTextboxElement.value.backgroundColor || 'transparent'
    }
  },
  { immediate: true }
)


// Modify font size
const handleElementFontsize = (mode: string) => {
  if (!handleGroupElement.value) return
  if (mode === '+') {
    handleGroupElement.value._objects.forEach(obj => {
      if (obj.type === ElementNames.TEXTBOX) {
        const textbox = obj as TextboxElement
        const fontSize = textbox.fontSize ? textbox.fontSize : 36
        textbox.set({fontSize: fontSize + 1})
      }
    })
  }
  else {
    handleGroupElement.value._objects.forEach(obj => {
      if (obj.type === ElementNames.TEXTBOX) {
        const textbox = obj as TextboxElement
        const fontSize = textbox.fontSize ? textbox.fontSize : 36
        textbox.set({fontSize: fontSize - 1})
      }
    })
  }
  canvas.renderAll()
}

// Update fill color
const updateFillColor = (color: string) => {
  fillColor.value = color
  if (!handleGroupElement.value) return

  const setFill = (groupElement: GroupLikeElement) => {
    groupElement._objects.forEach(obj => {
      const normalizedType = obj.type ? obj.type.toLowerCase() : ''
      if (normalizedType === ElementNames.GROUP || normalizedType === ElementNames.ACTIVE) {
        setFill(obj as GroupLikeElement)
        return
      }
      const canvasElement = obj as CanvasElement
      canvasElement.fill = color
    })
  }
  setFill(handleGroupElement.value)
  canvas.renderAll()

  addHistorySnapshot()
}

// Update font color
const updateFontColor = (color: string) => {
  fontColor.value = color
  if (!handleGroupElement.value) return

  handleGroupElement.value._objects.forEach(obj => {
    if (obj.type === ElementNames.TEXTBOX) {
      const textbox = obj as TextboxElement
      textbox.set({fill: color})
    }
  })
  canvas.renderAll()

  addHistorySnapshot()
}

// Update background color
const updateBackgroundColor = (color: string) => {
  backgroundColor.value = color
  if (!handleGroupElement.value) return

  handleGroupElement.value._objects.forEach(obj => {
    if (obj.type === ElementNames.TEXTBOX) {
      const textbox = obj as TextboxElement
      textbox.set({backgroundColor: color})
    }
  })
  canvas.renderAll()

  addHistorySnapshot()
}

// Update font size
const changeFontSize = (fontSize: number) => {
  if (!handleTextboxElement.value || !handleGroupElement.value) return
  handleGroupElement.value._objects.forEach(obj => {
    if (obj.type === ElementNames.TEXTBOX) {
      const textbox = obj as TextboxElement
      textbox.set({fontSize})
    }
  })
  canvas.renderAll()
}

// Update font family
const changeFontFamily = (fontFamily?: string) => {
  if (!handleTextboxElement.value || !handleGroupElement.value) return
  
  // If called from event, it might pass the value. If not, use the model value.
  // The VirtualizedFontSelect emits update:modelValue which calls this function.
  // But the template says: @update:model-value="changeFontFamily"
  // VirtualizedFontSelect emits the new value.
  // So changeFontFamily should accept the value.
  
  const newFont = fontFamily || handleTextboxElement.value.fontFamily
  
  handleGroupElement.value._objects.forEach(obj => {
    if (obj.type === ElementNames.TEXTBOX) {
      const textbox = obj as TextboxElement
      textbox.set({fontFamily: newFont})
    }
  })
  canvas.renderAll()
}

// Update outline color
const updateOutlineColor = (color: string) => {
  outlineColor.value = color
  if (!handleGroupElement.value) return

  handleGroupElement.value._objects.forEach(obj => {
    if (obj.type === ElementNames.IMAGE || obj.type === ElementNames.PATH) {
      const element = obj as ImageElement | PathElement
      element.set({stroke: color})
    }
  })
  canvas.renderAll()

  addHistorySnapshot()
}

// Update outline width
const changeOutlineWidth = () => {
  if (!handleGroupElement.value) return
  handleGroupElement.value._objects.forEach(obj => {
    if (obj.type === ElementNames.IMAGE || obj.type === ElementNames.PATH) {
      const element = obj as PathElement | ImageElement
      element.strokeWidth = outlineWidth.value
    }
  })
  canvas.renderAll()
}

// Update outline style
const changeOutlineStyle = (style: number) => {
  outlineStyle.value = style
  if (!handleGroupElement.value) return
  handleGroupElement.value._objects.forEach(obj => {
    if (obj.type === ElementNames.IMAGE || obj.type === ElementNames.PATH) {
      const element = obj as PathElement | ImageElement
      if (style === 1) {
        element.strokeDashArray = [5, 5]
      } else {
        element.strokeDashArray = null
      }
    }
  })
  canvas.renderAll()
}

const hasFontWeight = computed(() => {
  if (!handleTextboxElement.value) return false
  const weight = handleTextboxElement.value.fontWeight
  return weight !== 'normal' && weight !== '400'
})
const hasFontStyle = computed(() => handleTextboxElement.value?.fontStyle !== 'normal')
const hasUnderline = computed(() => handleTextboxElement.value?.underline)
const hasLinethrough = computed(() => handleTextboxElement.value?.linethrough)
const isAlign = (value: string) => {
  // Align buttons may store "justify-*" values; accept both forms.
  const current = handleTextboxElement.value?.textAlign
  return current === value || current === value.replace('justify-', '')
}

const handleElementBold = () => {
  if (!handleGroupElement.value) return
  const isBold = hasFontWeight.value
  handleGroupElement.value._objects.forEach(obj => {
    if (obj.type === ElementNames.TEXTBOX) {
      const textbox = obj as TextboxElement
      textbox.set({fontWeight: isBold ? 'normal' : 'bold'})
    }
  })
  canvas.renderAll()
}

const handleElementItalic = () => {
  if (!handleGroupElement.value) return
  const isItalic = hasFontStyle.value
  handleGroupElement.value._objects.forEach(obj => {
    if (obj.type === ElementNames.TEXTBOX) {
      const textbox = obj as TextboxElement
      textbox.set({fontStyle: isItalic ? 'normal' : 'italic'})
    }
  })
  canvas.renderAll()
}

const handleElementUnderline = () => {
  if (!handleGroupElement.value) return
  const isUnderline = hasUnderline.value
  handleGroupElement.value._objects.forEach(obj => {
    if (obj.type === ElementNames.TEXTBOX) {
      const textbox = obj as TextboxElement
      textbox.set({underline: !isUnderline})
    }
  })
  canvas.renderAll()
}

const handleElementLinethrough = () => {
  if (!handleGroupElement.value) return
  const isLinethrough = hasLinethrough.value
  handleGroupElement.value._objects.forEach(obj => {
    if (obj.type === ElementNames.TEXTBOX) {
      const textbox = obj as TextboxElement
      textbox.set({linethrough: !isLinethrough})
    }
  })
  canvas.renderAll()
}

const changeLineHeight = (lineHeight: number) => {
  if (!handleGroupElement.value) return
  handleGroupElement.value._objects.forEach(obj => {
    if (obj.type === ElementNames.TEXTBOX) {
      const textbox = obj as TextboxElement
      textbox.set({lineHeight})
    }
  })
  canvas.renderAll()
}

const changeCharSpacing = (charSpacing: number) => {
  if (!handleGroupElement.value) return
  handleGroupElement.value._objects.forEach(obj => {
    if (obj.type === ElementNames.TEXTBOX) {
      const textbox = obj as TextboxElement
      textbox.set({charSpacing})
    }
  })
  canvas.renderAll()
}

// Update text alignment
const updateTextAlign = (align: string) => {
  if (!handleGroupElement.value) return
  handleGroupElement.value._objects.forEach(obj => {
    if (obj.type === ElementNames.TEXTBOX) {
      const textbox = obj as TextboxElement
      textbox.set({textAlign: align})
    }
  })
  canvas.renderAll()
}
</script>

<style lang="scss" scoped>
.group-style-panel {
  user-select: none;
}
</style>