<template>
  <div class="flex h-full flex-col">
    <div class="min-h-0 flex-1 overflow-y-auto">
      <PanelSection title="Drawing">
        <template #actions>
          <button v-if="activeBrush" type="button" :class="TEXT_BUTTON_CLASS" @click="disableDrawing">
            <span>Stop</span>
          </button>
        </template>

        <div class="grid grid-cols-3 gap-2">
          <button
            v-for="brush in brushStyles"
            :key="brush.id"
            type="button"
            :class="TILE_CLASS"
            class="h-[68px]"
            :title="`${brush.label} brush: ${brush.hint}`"
            :aria-pressed="activeBrush === brush.id"
            :data-active="activeBrush === brush.id || undefined"
            @click="enableDrawing(brush.id)"
          >
            <component :is="brush.icon" />
            <span>{{ brush.label }}</span>

            <!-- Live stroke preview: reacts to the brush width -->
            <svg class="h-4 w-full shrink-0" viewBox="0 0 64 20" fill="none" aria-hidden="true">
              <path
                v-if="brush.id === 'pencil'"
                :d="pencilPreviewPath"
                stroke="currentColor"
                :stroke-width="pencilPreviewWidth"
                stroke-linecap="round"
                stroke-linejoin="round"
                opacity="0.9"
              />
              <template v-else-if="brush.id === 'circle'">
                <circle
                  v-for="(dot, index) in previewWavePoints"
                  :key="index"
                  :cx="dot.x"
                  :cy="dot.y"
                  :r="circlePreviewRadius"
                  fill="currentColor"
                  opacity="0.85"
                />
              </template>
              <template v-else>
                <circle
                  v-for="(dot, index) in sprayPreviewDots"
                  :key="index"
                  :cx="dot.x"
                  :cy="dot.y"
                  :r="dot.r * sprayPreviewScale"
                  fill="currentColor"
                  :opacity="dot.opacity"
                />
              </template>
            </svg>
          </button>
        </div>

        <PropRow label="Width">
          <PropSlider
            :model-value="brushWidth"
            :min="1"
            :max="50"
            :step="1"
            aria-label="Brush width"
            @update:model-value="(value) => (brushWidth = value)"
          />
        </PropRow>

        <PropRow label="Color">
          <PropColor
            :model-value="brushColor"
            alpha
            side="right"
            label="Brush color"
            @update:model-value="(value) => (brushColor = value)"
          />
        </PropRow>
      </PanelSection>

      <PanelSection title="Text">
        <div class="grid grid-cols-3 gap-2">
          <button
            v-for="tool in textTools"
            :key="tool.label"
            type="button"
            :class="TILE_CLASS"
            class="h-14"
            :title="tool.hint"
            @click="tool.add()"
          >
            <component :is="tool.icon" />
            <span>{{ tool.label }}</span>
          </button>
        </div>
      </PanelSection>

      <PanelSection title="Modules">
        <div class="grid grid-cols-3 gap-2">
          <button
            v-for="tool in moduleTools"
            :key="tool.label"
            type="button"
            :class="TILE_CLASS"
            class="h-14"
            :title="tool.hint"
            @click="tool.open()"
          >
            <component :is="tool.icon" />
            <span>{{ tool.label }}</span>
          </button>
        </div>
      </PanelSection>
    </div>
    
    <!-- QR Code dialog: laid out like the chart and formula editors (header, three columns, footer) -->
    <Dialog v-model:open="isQRDialogOpen">
      <CrispDialogContent
        class="flex flex-col overflow-hidden p-0"
        :max-width="920"
        :width-ratio="0.8"
        :max-height="640"
        :height-ratio="0.8"
        @interact-outside="(e: Event) => e.preventDefault()"
      >
        <div class="flex h-full min-h-0 flex-col">
          <!-- Header -->
          <div class="flex items-center gap-3 border-b border-prop-divider px-4 py-2.5 pr-12">
            <div class="min-w-0 flex-1">
              <DialogTitle>
                New QR code
              </DialogTitle>
              <DialogDescription>
                Pick a style, enter the URL or text, then adjust the code. The preview is what goes on the page.
              </DialogDescription>
            </div>
            <Badge variant="secondary" class="shrink-0 rounded-[5px] bg-prop-box text-[10px] font-medium text-prop-label hover:bg-prop-box">{{ QR_STYLE_LABELS[selectedQRStyle] }}</Badge>
          </div>

          <!-- Body -->
          <div class="grid min-h-0 flex-1 grid-cols-[248px_minmax(0,1fr)_minmax(280px,34%)]">
            <!-- Styles -->
            <div class="flex min-h-0 flex-col border-r border-prop-divider p-3">
              <h3 class="mb-2 text-[11px] font-semibold text-prop-title select-none">Style</h3>
              <div class="min-h-0 flex-1 space-y-3 overflow-y-auto pr-1">
                <div v-for="group in QR_STYLE_GROUPS" :key="group.label" class="space-y-1.5">
                  <p class="text-[10px] font-medium text-prop-label">{{ group.label }}</p>
                  <div class="grid grid-cols-3 gap-1.5">
                    <button
                      v-for="style in group.styles"
                      :key="style.id"
                      type="button"
                      :aria-pressed="selectedQRStyle === style.id"
                      :title="style.label"
                      class="flex flex-col items-center gap-1 rounded-[5px] border p-1.5 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/50"
                      :class="selectedQRStyle === style.id ? 'border-prop-border-strong bg-primary/10 text-prop-value' : 'border-transparent text-prop-label hover:bg-prop-box'"
                      @click="selectedQRStyle = style.id"
                    >
                      <img
                        v-if="stylePreviews[style.id]"
                        :src="stylePreviews[style.id]"
                        :alt="style.label"
                        class="aspect-square w-full rounded border object-contain"
                        draggable="false"
                      />
                      <span class="w-full truncate text-center text-[10px]">{{ style.label }}</span>
                    </button>
                  </div>
                </div>
              </div>
            </div>

            <!-- Content and options -->
            <div class="min-h-0 overflow-y-auto p-4">
              <div class="space-y-3">
                <SettingsCard title="Content">
                  <Input v-model="codeContent" placeholder="Enter URL or text" class="h-7 text-[11px]" />
                </SettingsCard>

                <SettingsCard title="Options">
                  <div class="space-y-1.5">
                    <Label class="text-[10px] text-prop-label">Error correction</Label>
                    <div :class="SEGMENTED_CLASS" role="radiogroup" aria-label="Error correction">
                      <button
                        v-for="level in ERROR_LEVELS"
                        :key="level.value"
                        type="button"
                        role="radio"
                        :aria-checked="codeError === level.value"
                        :aria-label="level.title"
                        :title="level.title"
                        :data-active="codeError === level.value || undefined"
                        :class="SEGMENT_CLASS"
                        @click="codeError = level.value"
                      >{{ level.label }}</button>
                    </div>
                    <p class="text-[10px] text-prop-label">Higher levels still scan when the code is partly covered, but the pattern gets denser.</p>
                  </div>

                  <div class="flex items-center justify-between gap-3">
                    <div class="min-w-0">
                      <Label class="text-[10px] text-prop-label">Spacing</Label>
                      <p class="text-[10px] text-prop-label">{{ codeSpace ? 'A quiet margin around the code' : 'The code sits edge to edge' }}</p>
                    </div>
                    <Switch v-model:checked="codeSpace" aria-label="Spacing" />
                  </div>
                </SettingsCard>
              </div>
            </div>

            <!-- Preview -->
            <div class="flex min-h-0 flex-col gap-2 border-l border-prop-divider p-3">
              <h3 class="text-[11px] font-semibold text-prop-title select-none">Preview</h3>
              <div class="flex min-h-0 flex-1 items-center justify-center rounded-[5px] bg-prop-box p-4">
                <img
                  v-if="previewSrc"
                  :src="previewSrc"
                  alt="QR code preview"
                  class="max-h-full max-w-full object-contain"
                  draggable="false"
                />
                <p v-else class="text-center text-[11px] text-prop-label">Enter a URL or text to see the code.</p>
              </div>
            </div>
          </div>

          <!-- Footer -->
          <div class="flex items-center justify-end gap-2 border-t border-prop-divider px-4 py-2.5">
            <Button variant="outline" class="h-7 rounded-[5px] border-prop-border bg-transparent px-3 text-[11px] hover:bg-prop-hover" @click="isQRDialogOpen = false">Cancel</Button>
            <Button class="h-7 rounded-[5px] px-3 text-[11px]" :disabled="!codeContent.trim()" @click="generateCustomQRCode">Generate</Button>
          </div>
        </div>
      </CrispDialogContent>
    </Dialog>

    <svg
      id="barcode"
      class="sr-only absolute h-0 w-0"
      aria-hidden="true"
      focusable="false"
    ></svg>
  </div>
</template>

<script lang="ts" setup>
import { computed, onUnmounted, ref, watch } from 'vue'
import { ArrowDownAZ, Barcode, ChartColumnBig, CircleDot, Heading1, Heading2, PencilLine, Pilcrow, QrCode, Rainbow, Sigma, SprayCan, Table as TableIcon, TypeOutline } from 'lucide-vue-next'
import * as fabric from 'fabric'
import { nanoid } from 'nanoid'

import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Dialog, DialogDescription, DialogTitle } from '@/components/ui/dialog'
import { Label } from '@/components/ui/label'
import { Input } from '@/components/ui/input'
import { Select, SelectContent, SelectGroup, SelectItem, SelectLabel, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Switch } from '@/components/ui/switch'
import CrispDialogContent from '@/components/ChartEditor/CrispDialogContent.vue'
import SettingsCard from '@/components/ChartEditor/SettingsCard.vue'
import { PanelSection, PropColor, PropRow, PropSlider, SEGMENTED_CLASS, SEGMENT_CLASS, TEXT_BUTTON_CLASS, TILE_CLASS } from '@/components/PropertyPanel'
import { toast } from '@/components/ui/toast'
import { encodeData, renderer25D, rendererRect, rendererRound, rendererRandRound, rendererDSJ, rendererRandRect, rendererImage, rendererCircle, rendererLine, rendererLine2, rendererFuncA, rendererFuncB, type CodeOption } from 'beautify-qrcode'
import JsBarCode from 'jsbarcode'
import { QRCodeType, Template } from '@/types/canvas'
import type { LinePoolItem, PathPoolItem } from '@/types/elements'
import { loadSVGFromString } from 'fabric'
import useCanvasScale from '@/hooks/useCanvasScale'
import useHandleCreate from '@/hooks/useHandleCreate'
import useChartEditor from '@/hooks/useChartEditor'
import useMathEditor from '@/hooks/useMathEditor'
import useHandleTemplate from '@/hooks/useHandleTemplate'
import { getImageDataURL, getImageText } from '@/utils/image'

import useCanvas from '@/views/Canvas/useCanvas'
import PathSection from './MaterialComponents/PathSection.vue'
import LineSection from './MaterialComponents/LineSection.vue'
import { useMainStore, useTemplatesStore } from '@/store'


const { addTemplate } = useHandleTemplate()
const { setCanvasTransform } = useCanvasScale()
const templatesStore = useTemplatesStore()
const mainStore = useMainStore()

// Tables have no rail tab of their own: this swaps the same left panel to the table editor.
const openTableEditor = () => mainStore.setPoolType('table')
// Charts have no panel: the button opens the chart editor straight away.
const { openCreate: openChartEditor } = useChartEditor()
const openCharts = () => openChartEditor()
// Formulas too: the button opens the formula editor.
const { openCreate: openFormulaEditor } = useMathEditor()
const openMathEditor = () => openFormulaEditor()
const {
  createQRCodeElement,
  createBarCodeElement,
  createImageElement,
  createTextElement,
  createPathElement,
  createLineElement,
  createArcTextElement,
  createVerticalTextElement,
  createVideoElement,
} = useHandleCreate()

const fileAccept = '.pdf,.psd,.cdr,.ai,.svg,.jpg,.jpeg,.png,.webp,.gif,.json,.mp4'
const isUploading = ref(false)
const isQRDialogOpen = ref(false)

const codeContent = ref<string>(window.location.href)
const codeSpace = ref(true)
const codeError = ref('0')
const selectedQRStyle = ref<QRCodeType>('A1')

// Drawing brush state
type BrushType = 'pencil' | 'circle' | 'spray'

const activeBrush = ref<BrushType | null>(null)
const brushWidth = ref(10)
const brushColor = ref('#000000')

// Brush style picker
const brushStyles = [
  { id: 'pencil' as BrushType, label: 'Pencil', hint: 'Solid, pen-like stroke', icon: PencilLine },
  { id: 'circle' as BrushType, label: 'Circle', hint: 'Overlapping round dabs', icon: CircleDot },
  { id: 'spray' as BrushType, label: 'Spray', hint: 'Scattered airbrush specks', icon: SprayCan },
]

// Stroke previews: geometry is shared between the brushes so each card shows
// the same path drawn in its own style, and sizes react to the brush width.
const PREVIEW_SAMPLES = 15

const previewWavePoints = computed(() =>
  Array.from({ length: PREVIEW_SAMPLES }, (_, index) => {
    const t = index / (PREVIEW_SAMPLES - 1)
    return {
      x: Number((4 + t * 56).toFixed(2)),
      y: Number((10 + Math.sin(t * Math.PI * 1.6) * 4.5).toFixed(2)),
    }
  }),
)

const pencilPreviewPath = computed(() => {
  const points = previewWavePoints.value
  let path = `M ${points[0].x} ${points[0].y}`
  for (let i = 1; i < points.length - 1; i++) {
    const midX = (points[i].x + points[i + 1].x) / 2
    const midY = (points[i].y + points[i + 1].y) / 2
    path += ` Q ${points[i].x} ${points[i].y} ${midX.toFixed(2)} ${midY.toFixed(2)}`
  }
  const last = points[points.length - 1]
  return `${path} L ${last.x} ${last.y}`
})

const sprayPreviewDots = computed(() =>
  Array.from({ length: 46 }, (_, index) => {
    const t = index / 45
    const waveY = 10 + Math.sin(t * Math.PI * 1.6) * 4.5
    // Deterministic pseudo-random jitter so the specks look scattered
    const x = 4 + t * 56 + ((((index * 37) % 11) - 5) * 0.8)
    const y = waveY + ((((index * 53) % 13) - 6) * 0.7)
    return {
      x: Number(x.toFixed(2)),
      y: Number(y.toFixed(2)),
      r: Number((0.55 + ((index * 29) % 5) * 0.14).toFixed(2)),
      opacity: Number((0.4 + ((index * 17) % 5) * 0.12).toFixed(2)),
    }
  }),
)

const pencilPreviewWidth = computed(() => Math.max(1.2, Math.min(3.4, brushWidth.value / 5)))
const circlePreviewRadius = computed(() => Math.max(1.3, Math.min(3.1, brushWidth.value / 6.5)))
const sprayPreviewScale = computed(() => Math.max(0.6, Math.min(1.5, brushWidth.value / 12)))

let hasDrawingHistoryListener = false
const handlePathCreated = ({ path }: { path?: fabric.FabricObject }) => {
  if (!path) return
  if (!path.id) {
    path.set('id', nanoid(10))
  }
  templatesStore.addElement(path)
}

const registerDrawingHistory = (canvasInstance: fabric.Canvas) => {
  if (hasDrawingHistoryListener) return

  canvasInstance.on('path:created', handlePathCreated)
  hasDrawingHistoryListener = true
}

// The renderers take the encoded code (encodeData's result), not the options
const generateQRCodeMap: Record<QRCodeType, (encoded: string) => string> = {
  A1: rendererRect,
  A2: rendererRound,
  A3: rendererRandRound,
  SP1: rendererDSJ,
  SP2: rendererRandRect,
  SP3: rendererCircle,
  B1: renderer25D,
  C1: rendererImage,
  A_a1: rendererLine,
  A_a2: rendererLine2,
  A_b1: rendererFuncA,
  A_b2: rendererFuncB,
}

const allowedExtensions = fileAccept.split(',').map(ext => ext.trim())

const handleFileUpload = async (files: FileList | File[]) => {
  const fileArray = Array.isArray(files) ? files : Array.from(files)
  const file = fileArray[0]
  if (!file)
    return

  const suffix = file.name.split('.').pop()?.toLowerCase()
  if (!suffix || !allowedExtensions.includes(`.${suffix}`)) {
    toast({
      variant: 'destructive',
      title: 'Unsupported file type',
      description: `.${suffix ?? 'unknown'} files are not supported.`,
    })
    return
  }

  const [canvas] = useCanvas()
  isUploading.value = true
  try {
    if (suffix === 'svg') {
      const dataText = await getImageText(file)
      const content = await loadSVGFromString(dataText)
      canvas.add(...(content.objects as any))
      canvas.renderAll()
    }
    else if (suffix === 'json') {
      const dataText = await getImageText(file)
      const template = JSON.parse(dataText)
      await addTemplate(template)
    }
    else if (['jpg', 'jpeg', 'png', 'webp', 'gif'].includes(suffix)) {
      const dataURL = await getImageDataURL(file)
      createImageElement(dataURL)
    }
    else if (suffix === 'mp4') {
      const dataURL = URL.createObjectURL(file)
      createVideoElement(dataURL)
    }

  }
  catch (error) {
    const description = error instanceof Error ? error.message : 'Unknown error'
    toast({
      variant: 'destructive',
      title: 'Upload failed',
      description,
    })
  }
  finally {
    isUploading.value = false
    canvas.renderAll()
  }
}

const getCodeOption = (width = 118, height = 118): CodeOption => {
  return {
    text: codeContent.value,
    width,
    height,
    correctLevel: Number(codeError.value),
    isSpace: codeSpace.value,
  }
}

const getEncodeData = (width = 118, height = 118) => {
  const codeOption = getCodeOption(width, height)
  return encodeData(codeOption)
}

const createBarElement = () => {
  const codeOption: JsBarCode.BaseOptions = {
    format: 'pharmacode',
    lineColor: '#0aa',
    width: 4,
    height: 40,
    displayValue: false,
  }
  JsBarCode('#barcode', '1234', codeOption)
  const barcode = document.getElementById('barcode')
  if (!barcode) return
  const serialized = new XMLSerializer().serializeToString(barcode)
  const src = `data:image/svg+xml;base64,${btoa(serialized)}`
  createBarCodeElement(src, '1234', codeOption)
}

const openQRCodeDialog = () => {
  isQRDialogOpen.value = true
}

const createQRElement = (style: QRCodeType) => {
  const codeOption = getCodeOption(118, 118)
  // beautify-qrcode renderers expect the ENCODED qrcode instance (returned by
  // encodeData), not the raw options object — passing options directly throws
  // "Cannot read properties of undefined (reading 'width')" and leaves the
  // dialog hanging without creating an element.
  const encoded = encodeData(codeOption)
  if (!encoded) return
  const svgString = generateQRCodeMap[style](encoded)
  const src = `data:image/svg+xml;base64,${btoa(svgString)}`
  const qrOption = {
    codeStyle: style,
    codeSpace: codeSpace.value,
    codeError: Number(codeError.value),
  }
  createQRCodeElement(src, qrOption, codeContent.value)
}

const generateCustomQRCode = () => {
  createQRElement(selectedQRStyle.value)
  isQRDialogOpen.value = false
}

/** The QR code styles, under the names the dialog shows them with */
const QR_STYLE_LABELS: Record<QRCodeType, string> = {
  A1: 'Square',
  A2: 'Rounded',
  A3: 'Random round',
  SP1: 'DSJ',
  SP2: 'Random rect',
  SP3: 'Circle',
  B1: '3D',
  C1: 'Image',
  A_a1: 'Line 1',
  A_a2: 'Line 2',
  A_b1: 'Function A',
  A_b2: 'Function B',
}

/** The styles in the dialog's picker, in groups */
const QR_STYLE_GROUPS = [
  { label: 'Basic', ids: ['A1', 'A2', 'A3'] },
  { label: 'Special', ids: ['SP1', 'SP2', 'SP3', 'B1', 'C1'] },
  { label: 'Line', ids: ['A_a1', 'A_a2', 'A_b1', 'A_b2'] },
].map((group) => ({
  label: group.label,
  styles: group.ids.map((id) => ({ id: id as QRCodeType, label: QR_STYLE_LABELS[id as QRCodeType] })),
}))

/** Error correction, as the segments of the Options card */
const ERROR_LEVELS = [
  { value: '0', label: '7%', title: 'Low (7%)' },
  { value: '1', label: '15%', title: 'Medium (15%)' },
  { value: '2', label: '25%', title: 'Quartile (25%)' },
  { value: '3', label: '30%', title: 'High (30%)' },
] as const

/** The code for a style as an image source, or '' while there is nothing to encode */
const renderQR = (style: QRCodeType, size: number) => {
  if (!codeContent.value.trim()) return ''
  try {
    const encoded = encodeData({
      text: codeContent.value,
      width: size,
      height: size,
      correctLevel: Number(codeError.value),
      isSpace: codeSpace.value,
    })
    if (!encoded) return ''
    return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(generateQRCodeMap[style](encoded))}`
  } catch {
    return ''
  }
}

/** Thumbnails of every style for the current content */
const stylePreviews = computed(() => Object.fromEntries(
  QR_STYLE_GROUPS.flatMap((group) => group.styles.map((style) => [style.id, renderQR(style.id, 118)])),
) as Partial<Record<QRCodeType, string>>)

/** The large preview: the selected style with the current options */
const previewSrc = computed(() => renderQR(selectedQRStyle.value, 220))

const drawText = (fontSize: number, textStyle: 'transverse' | 'direction' = 'transverse', textHollow = false) => {
  createTextElement(fontSize, textStyle, textHollow)
}

const drawArcText = () => {
  createArcTextElement(36)
}

const drawVerticalText = (fontSize: number) => {
  createVerticalTextElement(fontSize)
}

/** The Text tiles */
const textTools = [
  { label: 'Title', hint: 'Add a title (80px)', icon: Heading1, add: () => drawText(80) },
  { label: 'Subtitle', hint: 'Add a subtitle (60px)', icon: Heading2, add: () => drawText(60) },
  { label: 'Body', hint: 'Add body text (36px)', icon: Pilcrow, add: () => drawText(36) },
  { label: 'Vertical', hint: 'Add vertical text', icon: ArrowDownAZ, add: () => drawVerticalText(36) },
  { label: 'Hollow', hint: 'Add hollow text', icon: TypeOutline, add: () => drawText(36, undefined, true) },
  { label: 'Arc', hint: 'Add arc text', icon: Rainbow, add: () => drawArcText() },
]

/** The Modules tiles */
const moduleTools = [
  { label: 'Barcode', hint: 'Generate a barcode', icon: Barcode, open: () => createBarElement() },
  { label: 'QR Code', hint: 'Generate a QR code', icon: QrCode, open: () => openQRCodeDialog() },
  { label: 'Math', hint: 'Math formula', icon: Sigma, open: () => openMathEditor() },
  { label: 'Table', hint: 'Insert and edit tables', icon: TableIcon, open: () => openTableEditor() },
  { label: 'Chart', hint: 'Charts from your data', icon: ChartColumnBig, open: () => openCharts() },
]

const drawPath = (shape: PathPoolItem) => {
  createPathElement(shape.path)
}

const drawLine = (line: LinePoolItem) => {
  const strokeDashArray: [number, number] | undefined = line.style === 'dashed' ? [6, 6] : undefined
  createLineElement(
    line.data,
    line.points[0],
    line.points[1],
    strokeDashArray,
    Boolean(line.isCurve),
    Boolean(line.isCubic),
    Boolean(line.isElbow),
  )
}

// Enable drawing mode with different brush types
const enableDrawing = (brushType: BrushType) => {
  const [canvasInstance] = useCanvas()
  if (!canvasInstance) {
    console.error('Canvas is not initialized')
    return
  }

  registerDrawingHistory(canvasInstance)
  
  activeBrush.value = brushType
  canvasInstance.isDrawingMode = true
  
  // Create appropriate brush based on type
  if (brushType === 'pencil') {
    canvasInstance.freeDrawingBrush = new fabric.PencilBrush(canvasInstance)
  } else if (brushType === 'circle') {
    canvasInstance.freeDrawingBrush = new fabric.CircleBrush(canvasInstance)
  } else {
    canvasInstance.freeDrawingBrush = new fabric.SprayBrush(canvasInstance)
  }
  
  // Set brush properties
  if (canvasInstance.freeDrawingBrush) {
    canvasInstance.freeDrawingBrush.color = brushColor.value
    canvasInstance.freeDrawingBrush.width = brushWidth.value

    if (brushType === 'spray' && canvasInstance.freeDrawingBrush instanceof fabric.SprayBrush) {
      canvasInstance.freeDrawingBrush.density = Math.max(10, brushWidth.value * 2)
      canvasInstance.freeDrawingBrush.dotWidth = Math.max(1, brushWidth.value / 6)
      canvasInstance.freeDrawingBrush.dotWidthVariance = Math.max(1, brushWidth.value / 8)
    }
  }
  
  toast({
    title: `${brushType.charAt(0).toUpperCase() + brushType.slice(1)} brush enabled`,
    description: 'Click "Stop" button or press ESC to exit drawing mode',
  })
}

// Disable drawing mode
const disableDrawing = () => {
  const [canvasInstance] = useCanvas()
  if (!canvasInstance) return
  
  canvasInstance.isDrawingMode = false
  activeBrush.value = null
  
  toast({
    title: 'Drawing mode disabled',
    description: 'You can now select and edit objects',
  })
}

// Watch brush properties and update active brush
watch([brushWidth, brushColor], () => {
  const [canvasInstance] = useCanvas()
  if (canvasInstance?.freeDrawingBrush && activeBrush.value) {
    canvasInstance.freeDrawingBrush.color = brushColor.value
    canvasInstance.freeDrawingBrush.width = brushWidth.value

    if (activeBrush.value === 'spray' && canvasInstance.freeDrawingBrush instanceof fabric.SprayBrush) {
      canvasInstance.freeDrawingBrush.density = Math.max(10, brushWidth.value * 2)
      canvasInstance.freeDrawingBrush.dotWidth = Math.max(1, brushWidth.value / 6)
      canvasInstance.freeDrawingBrush.dotWidthVariance = Math.max(1, brushWidth.value / 8)
    }
  }
})

onUnmounted(() => {
  const [canvasInstance] = useCanvas()
  if (!canvasInstance) return
  if (hasDrawingHistoryListener) {
    canvasInstance.off('path:created', handlePathCreated)
    hasDrawingHistoryListener = false
  }
  canvasInstance.isDrawingMode = false
})
</script>
