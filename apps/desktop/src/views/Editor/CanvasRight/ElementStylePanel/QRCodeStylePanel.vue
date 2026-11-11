<template>
  <div class="qrcode-style-panel">
    <ElementPosition/>

    <PanelSection title="QR code">
      <PropRow label="Content">
        <input
          v-model="handleElement.codeContent"
          :class="TEXT_INPUT_CLASS"
          placeholder="Content"
          aria-label="QR code content"
          @change="updateCodeContent"
          @keydown.stop
        />
      </PropRow>
      <PropRow label="Style" class="items-start">
      <div class="grid min-w-0 flex-1 grid-cols-4 gap-1 py-1">
        <button
          v-for="item in QRCodeStyleLibs"
          :key="item.index"
          type="button"
          :title="item.name"
          :aria-label="`Style ${item.name}`"
          :aria-pressed="handleElement.codeOption.codeStyle === item.name"
          :class="[
            'relative flex aspect-square items-center justify-center overflow-hidden rounded-[4px] bg-white transition-all focus-visible:outline-none',
            handleElement.codeOption.codeStyle === item.name
              ? 'ring-2 ring-foreground/70'
              : 'ring-1 ring-inset ring-black/10 hover:ring-foreground/40 dark:ring-white/10',
          ]"
          @click="generateQRCode(item.name as QRCodeType)"
        >
          <img
            v-if="item.name !== 'C2'"
            :src="`data:image/svg+xml;base64,` + getC2QRcode(item.name)"
            :alt="item.name"
            class="h-full w-full object-contain p-1"
          >
          <span v-else class="text-[10px] font-medium text-neutral-500">{{ item.name }}</span>
        </button>
      </div>
      </PropRow>
      <PropRow label="Margin">
        <PropSelect
          aria-label="Margin"
          :model-value="String(handleElement.codeOption.codeSpace)"
          :options="paddingOptions.map((option) => ({ label: option.label, value: String(option.value) }))"
          @update:model-value="(value) => { handleElement.codeOption.codeSpace = value === 'true'; updateCodeSpace() }"
        />
      </PropRow>
      <PropRow label="Recovery">
        <div :class="SEGMENTED_CLASS" class="flex-1">
          <button
            v-for="option in errorLevelOptions"
            :key="option.value"
            type="button"
            :class="SEGMENT_CLASS"
            class="tabular-nums"
            :title="`Error correction ${option.label}`"
            :aria-pressed="String(handleElement.codeOption.codeError) === option.value"
            :data-active="String(handleElement.codeOption.codeError) === option.value || undefined"
            @click="handleElement.codeOption.codeError = Number(option.value); updateCodeError()"
          >{{ option.label }}</button>
        </div>
      </PropRow>
    </PanelSection>

    <ElementOpacity />
    <ElementStroke />
    <ElementShadow :hasShadow="hasShadow" />
  </div>
</template>

<script lang="ts" setup>
import { computed, ref } from 'vue'
import { storeToRefs } from 'pinia'
import { useMainStore, useTemplatesStore } from '@/store'
import { QRCodeStyleLibs } from '@/configs/codeStyles'
import { 
  encodeData,
  renderer25D,
  rendererRect,
  rendererRound,
  rendererRandRound,
  rendererDSJ,
  rendererRandRect,
  rendererImage,
  rendererCircle,
  rendererLine,
  rendererLine2,
  rendererFuncA,
  rendererFuncB,
  CodeOption
} from 'beautify-qrcode'
import { QRCodeElement, QRCodeType } from '@/types/canvas'
import useCanvas from '@/views/Canvas/useCanvas'
import ElementPosition from '../Components/ElementPosition.vue'
import ElementStroke from '../Components/ElementStroke.vue'
import ElementShadow from '../Components/ElementShadow.vue'
import ElementOpacity from '../Components/ElementOpacity.vue'
import { PanelSection, PropRow, PropSelect, TEXT_INPUT_CLASS, SEGMENTED_CLASS, SEGMENT_CLASS } from '@/components/PropertyPanel'

const QRSize = ref(100)
const mainStore = useMainStore()
const templatesStore = useTemplatesStore()
const [ canvas ] = useCanvas()
const { canvasObject } = storeToRefs(mainStore)

const paddingOptions = [
  { value: true, label: 'No Padding' },
  { value: false, label: 'Standard' }
]

const errorLevelOptions = [
  { value: '0', label: '7%' },
  { value: '1', label: '15%' },
  { value: '2', label: '25%' },
  { value: '3', label: '30%' }
]

const generateQRCodeMap = {
  'A1': rendererRect,
  'A2': rendererRound,
  'A3': rendererRandRound,
  'SP1': rendererDSJ,
  'SP2': rendererRandRect,
  'SP3': rendererCircle,
  'B1': renderer25D,
  'C1': rendererImage,
  'A_a1': rendererLine,
  'A_a2': rendererLine2,
  'A_b1': rendererFuncA,
  'A_b2': rendererFuncB,
}

const handleElement = computed(() => canvasObject.value as QRCodeElement)
const hasShadow = computed(() => handleElement.value.shadow ? true : false)

// Update QR code content
const updateCodeContent = () => {
  generateQRCode()
}

// Update code padding
const updateCodeSpace = () => {
  generateQRCode()
}

// Update error correction level
const updateCodeError = () => {
  generateQRCode()
}

// Get encode data for QR code
const getEncodeData = (width = QRSize.value, height = QRSize.value) => {
  const codeOption: CodeOption = {
    text: handleElement.value.codeContent,
    width,
    height,
    correctLevel: Number(handleElement.value.codeOption.codeError),
    isSpace: handleElement.value.codeOption.codeSpace
  }
  return encodeData(codeOption)
}

const getC2QRcode = (name: string) => {
  return btoa(generateQRCodeMap[name as QRCodeType](getEncodeData()))
}

const generateQRCode = async (style?: QRCodeType) => {
  const encodeData = getEncodeData()
  if (style) handleElement.value.codeOption.codeStyle = style
  if (!encodeData) return
  const codeStyle = handleElement.value.codeOption.codeStyle as QRCodeType
  const src = `data:image/svg+xml;base64,` + btoa(generateQRCodeMap[codeStyle](encodeData))
  const qrcodeElement = canvasObject.value as QRCodeElement
  await qrcodeElement.setSrc(src)
  templatesStore.modifedElement(qrcodeElement, { src })
  canvas.renderAll()
}
</script>

<style lang="scss" scoped>
// Compact shadcn styling - minimal custom styles needed
</style>