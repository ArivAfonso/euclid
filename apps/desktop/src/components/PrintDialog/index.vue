<template>
  <Dialog v-model:open="printDialogOpen">
    <DialogContent class="max-w-[860px] gap-0 overflow-hidden p-0 select-none">
      <DialogHeader class="mx-0 mt-0">
        <DialogTitle>
          Print
        </DialogTitle>
        <DialogDescription>
          Choose pages, paper and output. The preview shows each sheet as it will print.
        </DialogDescription>
      </DialogHeader>

      <div class="grid grid-cols-[minmax(0,1fr)_300px] border-t border-prop-divider">
        <!-- Preview -->
        <div class="flex min-w-0 flex-col gap-3 bg-prop-box p-4">
          <div ref="previewBox" class="relative h-[400px]">
            <div
              v-if="preview"
              class="absolute bg-white shadow-md ring-1 ring-black/10"
              :style="px(preview.sheetBox)"
            >
              <!-- Printable area, so margins read at a glance -->
              <div
                v-if="hasMargins"
                class="pointer-events-none absolute border border-dashed border-black/15"
                :style="px(scaled(preview.layout.clip))"
              ></div>
              <div class="absolute overflow-hidden" :style="px(scaled(preview.layout.clip))">
                <img
                  v-if="previewUrl"
                  :src="previewUrl"
                  alt=""
                  class="absolute max-w-none"
                  :class="{ grayscale: prefs.color === 'grayscale' }"
                  :style="px(scaled(preview.imageInClip))"
                />
              </div>
              <div
                v-for="(line, i) in preview.marks"
                :key="i"
                class="absolute border-black"
                :class="line.width ? 'border-t' : 'border-l'"
                :style="px(scaled(line))"
              ></div>
            </div>

            <div v-if="previewLoading" class="absolute inset-0 flex items-center justify-center">
              <Loader2 class="h-5 w-5 animate-spin text-prop-label" />
            </div>
            <div v-if="!selectedPages.length" class="absolute inset-0 flex items-center justify-center text-[11px] text-prop-label">
              {{ rangeError ?? 'No pages selected' }}
            </div>
          </div>

          <div class="flex items-center justify-between text-[11px] text-prop-label">
            <div class="flex items-center gap-1">
              <Button variant="ghost" size="sm" class="h-6 w-6 p-0" :disabled="previewPos <= 0" aria-label="Previous sheet" @click="previewPos--">
                <ChevronLeft class="!size-3.5" />
              </Button>
              <span class="min-w-[92px] text-center tabular-nums">
                <template v-if="selectedPages.length">Sheet {{ previewPos + 1 }} of {{ selectedPages.length }}</template>
                <template v-else>—</template>
              </span>
              <Button variant="ghost" size="sm" class="h-6 w-6 p-0" :disabled="previewPos >= selectedPages.length - 1" aria-label="Next sheet" @click="previewPos++">
                <ChevronRight class="!size-3.5" />
              </Button>
            </div>
            <span v-if="preview" class="tabular-nums">
              Page {{ previewPage + 1 }} · {{ sheetLabel }}
            </span>
          </div>
        </div>

        <!-- Options -->
        <fieldset :disabled="printing" class="max-h-[460px] min-w-0 space-y-4 overflow-y-auto border-l border-prop-divider p-4 text-[11px]">
          <section v-if="native" class="space-y-2">
            <h3 :class="SECTION_HEADING">Printer</h3>
            <Select v-model="selectedPrinter" :disabled="!printers.length">
              <SelectTrigger class="h-7 text-[11px]" aria-label="Printer">
                <SelectValue :placeholder="printersLoading ? 'Looking for printers…' : 'No printers found'" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem v-for="printer in printers" :key="printer.name" :value="printer.name" class="text-[11px]">
                  {{ printer.displayName }}{{ printer.isDefault ? ' (default)' : '' }}
                </SelectItem>
              </SelectContent>
            </Select>
            <div class="flex items-center justify-between gap-2">
              <Label for="print-copies" class="text-[11px] font-medium text-prop-value">Copies</Label>
              <Input
                id="print-copies"
                v-model.number="copies"
                type="number"
                min="1"
                max="999"
                class="h-7 w-16 text-right font-mono text-[11px]"
                @blur="copies = clampCopies(copies)"
              />
            </div>
            <div v-if="copies > 1" class="flex items-center justify-between gap-2">
              <Label for="print-collate" class="text-[11px] font-medium text-prop-value">Collate</Label>
              <Switch id="print-collate" v-model="prefs.collate" :class="SMALL_SWITCH_CLASS" />
            </div>
          </section>

          <section class="space-y-2">
            <h3 :class="SECTION_HEADING">Pages</h3>
            <SegmentedControl v-model="pageMode" :options="pageModeOptions" label="Pages" />
            <template v-if="pageMode === 'custom'">
              <Input
                v-model="customRange"
                placeholder="e.g. 1-3, 5"
                aria-label="Page range"
                class="h-7 text-[11px]"
                :class="{ 'ring-1 ring-destructive': rangeError }"
              />
              <p class="text-[11px]" :class="rangeError ? 'text-destructive' : 'text-prop-label'">
                {{ rangeError ?? `Pages 1–${pageCount}, separated by commas` }}
              </p>
            </template>
          </section>

          <section class="space-y-2">
            <h3 :class="SECTION_HEADING">Layout</h3>
            <div class="space-y-1">
              <Label class="text-[11px] font-medium text-prop-value">Paper size</Label>
              <Select v-model="prefs.paper">
                <SelectTrigger class="h-7 text-[11px]" aria-label="Paper size">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem v-for="option in paperOptions" :key="option.value" :value="option.value" class="text-[11px]">
                    {{ option.label }}
                  </SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div class="space-y-1">
              <Label class="text-[11px] font-medium text-prop-value">Orientation</Label>
              <SegmentedControl v-model="prefs.orientation" :options="ORIENTATION_OPTIONS" label="Orientation" :disabled="designPaper" />
            </div>
            <div class="space-y-1">
              <Label class="text-[11px] font-medium text-prop-value">Scale</Label>
              <SegmentedControl v-model="prefs.scale" :options="SCALE_OPTIONS" label="Scale" :disabled="designPaper" />
            </div>
            <div class="space-y-1">
              <Label class="text-[11px] font-medium text-prop-value">Margins</Label>
              <Select v-model="prefs.margin" :disabled="designPaper">
                <SelectTrigger class="h-7 text-[11px]" aria-label="Margins">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem v-for="option in MARGIN_OPTIONS" :key="option.value" :value="option.value" class="text-[11px]">
                    {{ option.label }}
                  </SelectItem>
                </SelectContent>
              </Select>
            </div>
            <p v-if="designPaper" class="text-[11px] text-prop-label">
              Paper matches each page's design size, so it prints edge to edge.
            </p>
          </section>

          <section class="space-y-2">
            <h3 :class="SECTION_HEADING">Output</h3>
            <div class="space-y-1">
              <Label class="text-[11px] font-medium text-prop-value">Color</Label>
              <SegmentedControl v-model="prefs.color" :options="COLOR_OPTIONS" label="Color" />
            </div>
            <div class="space-y-1">
              <Label class="text-[11px] font-medium text-prop-value">Quality</Label>
              <SegmentedControl v-model="prefs.quality" :options="QUALITY_OPTIONS" label="Quality" />
              <p class="text-[11px] text-prop-label">{{ QUALITY_DPI[prefs.quality] }} dpi</p>
            </div>
            <div v-if="native" class="space-y-1">
              <Label class="text-[11px] font-medium text-prop-value">Two-sided</Label>
              <Select v-model="prefs.duplex">
                <SelectTrigger class="h-7 text-[11px]" aria-label="Two-sided">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem v-for="option in DUPLEX_OPTIONS" :key="option.value" :value="option.value" class="text-[11px]">
                    {{ option.label }}
                  </SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div class="flex items-center justify-between gap-3 pt-1">
              <div class="space-y-0.5">
                <Label for="print-background" class="text-[11px] font-medium text-prop-value">Background</Label>
                <p class="text-[11px] text-prop-label">Print the artboard color</p>
              </div>
              <Switch id="print-background" v-model="prefs.background" :class="SMALL_SWITCH_CLASS" />
            </div>
            <div class="flex items-center justify-between gap-3">
              <div class="space-y-0.5">
                <Label for="print-crop-marks" class="text-[11px] font-medium text-prop-value">Crop marks</Label>
                <p class="text-[11px] text-prop-label">Trim lines at each corner</p>
              </div>
              <Switch id="print-crop-marks" v-model="prefs.cropMarks" :class="SMALL_SWITCH_CLASS" />
            </div>
          </section>

          <p v-if="!native" class="rounded-[5px] bg-prop-box px-2.5 py-2 text-[11px] text-prop-label">
            Printer, copies and two-sided printing are chosen in your browser's print dialog.
          </p>
        </fieldset>
      </div>

      <div class="flex items-center justify-between gap-3 border-t border-prop-divider px-4 py-3">
        <span class="text-[11px] text-prop-label">{{ summary }}</span>
        <div class="flex items-center gap-2">
          <Button
            v-if="native"
            variant="ghost"
            size="sm"
            class="h-7 rounded-[5px] px-3 text-[11px]"
            :disabled="!canPrint"
            title="Print through the system dialog, starting from these settings"
            @click="print(true)"
          >
            System dialog…
          </Button>
          <Button variant="outline" size="sm" class="h-7 rounded-[5px] border-prop-border bg-transparent px-3 text-[11px] hover:bg-prop-hover" @click="printDialogOpen = false">Cancel</Button>
          <Button size="sm" class="h-7 min-w-[96px] rounded-[5px] text-[11px]" :disabled="!canPrint" @click="print(false)">
            <Loader2 v-if="printing" class="!size-3.5 animate-spin" />
            {{ printing ? progressLabel : 'Print' }}
          </Button>
        </div>
      </div>
    </DialogContent>
  </Dialog>
</template>

<script lang="ts" setup>
import { computed, ref, watch } from 'vue'
import { storeToRefs } from 'pinia'
import { useElementSize, useLocalStorage } from '@vueuse/core'
import { ChevronLeft, ChevronRight, Loader2 } from 'lucide-vue-next'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Switch } from '@/components/ui/switch'
import { SMALL_SWITCH_CLASS } from '@/components/PropertyPanel'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { toast } from '@/components/ui/toast/use-toast'
import SegmentedControl from './SegmentedControl.vue'
import { useTemplatesStore } from '@/store'
import usePrintDialog from '@/hooks/usePrintDialog'
import type { Template } from '@/types/canvas'
import type { PrinterSummary } from '@/types/electron'
import { getTemplateArtboardSize } from '@/utils/projectImport'
import {
  PAPER_SIZES, MARGIN_MM, QUALITY_DPI,
  computeSheetLayout, cropMarkLines, designSizeMm, nativePageSize, parsePageRange, renderScale,
  type Box, type MarginPreset, type Orientation, type PaperSizeId, type QualityId, type ScaleMode, type SheetLayout,
} from '@/utils/print/printLayout'
import { renderPrintPage } from '@/utils/print/renderPrintPage'
import { canPrintNatively, printSheets, type PrintDuplexMode, type RenderedSheet } from '@/utils/print/printRunner'
import { getFieldContext, type FieldContext } from '@/extension/text/textFields'

const SECTION_HEADING = 'text-[11px] font-semibold text-prop-title'

const ORIENTATION_OPTIONS = [
  { value: 'auto', label: 'Auto' },
  { value: 'portrait', label: 'Portrait' },
  { value: 'landscape', label: 'Landscape' },
] as const satisfies readonly { value: Orientation; label: string }[]

const SCALE_OPTIONS = [
  { value: 'fit', label: 'Fit' },
  { value: 'fill', label: 'Fill' },
  { value: 'actual', label: 'Actual size' },
] as const satisfies readonly { value: ScaleMode; label: string }[]

const MARGIN_OPTIONS = (Object.keys(MARGIN_MM) as MarginPreset[]).map((value) => ({
  value,
  label: `${value[0].toUpperCase()}${value.slice(1)}${MARGIN_MM[value] ? ` · ${MARGIN_MM[value]} mm` : ''}`,
}))

const COLOR_OPTIONS = [
  { value: 'color', label: 'Color' },
  { value: 'grayscale', label: 'Black & white' },
] as const

const QUALITY_OPTIONS = [
  { value: 'draft', label: 'Draft' },
  { value: 'normal', label: 'Normal' },
  { value: 'high', label: 'High' },
] as const satisfies readonly { value: QualityId; label: string }[]

const DUPLEX_OPTIONS = [
  { value: 'simplex', label: 'Off' },
  { value: 'longEdge', label: 'Flip on long edge' },
  { value: 'shortEdge', label: 'Flip on short edge' },
] as const satisfies readonly { value: PrintDuplexMode; label: string }[]

/** Preview bitmaps: sharp on a 2× screen at the preview's size, and quick to draw */
const PREVIEW_MAX_SIDE_PX = 900

/** US-style locales print on Letter; everywhere else on A4 */
const defaultPaper = (): PaperSizeId =>
  /-(US|CA|MX|PH)$/i.test(typeof navigator === 'undefined' ? '' : navigator.language) ? 'letter' : 'a4'

interface PrintPreferences {
  printer: string
  paper: PaperSizeId
  orientation: Orientation
  scale: ScaleMode
  margin: MarginPreset
  color: 'color' | 'grayscale'
  quality: QualityId
  duplex: PrintDuplexMode
  background: boolean
  cropMarks: boolean
  collate: boolean
}

// Remembered between prints, like a system print dialog
const prefs = useLocalStorage<PrintPreferences>('euclid-print-preferences', {
  printer: '',
  paper: defaultPaper(),
  orientation: 'auto',
  scale: 'fit',
  margin: 'normal',
  color: 'color',
  quality: 'normal',
  duplex: 'simplex',
  background: true,
  cropMarks: false,
  collate: true,
}, { mergeDefaults: true })

const { printDialogOpen } = usePrintDialog()
const templatesStore = useTemplatesStore()
const { templates, templateIndex } = storeToRefs(templatesStore)
const native = canPrintNatively()

const pageCount = computed(() => templates.value.length)
const designPaper = computed(() => prefs.value.paper === 'design')
const hasMargins = computed(() => !designPaper.value && (MARGIN_MM[prefs.value.margin] > 0 || prefs.value.cropMarks))

// ─── Pages ───────────────────────────────────────────────────

const pageMode = ref<'all' | 'current' | 'custom'>('all')
const customRange = ref('')
const copies = ref(1)
const clampCopies = (value: number) => Math.min(999, Math.max(1, Math.round(Number(value)) || 1))

const pageModeOptions = computed(() => [
  { value: 'all' as const, label: `All (${pageCount.value})` },
  { value: 'current' as const, label: 'Current' },
  { value: 'custom' as const, label: 'Custom' },
])

const parsedRange = computed(() => parsePageRange(customRange.value, pageCount.value))
const rangeError = computed(() =>
  pageMode.value === 'custom' && customRange.value.trim() && !parsedRange.value
    ? `Use page numbers from 1 to ${pageCount.value}, like 1-3, 5`
    : null)

/** 0-based page indices to print, in order */
const selectedPages = computed<number[]>(() => {
  if (pageMode.value === 'current') return [templateIndex.value]
  if (pageMode.value === 'custom') return parsedRange.value ?? []
  return templates.value.map((_, i) => i)
})

// ─── Layout ──────────────────────────────────────────────────

const layoutOptions = computed(() => ({
  paper: prefs.value.paper,
  orientation: prefs.value.orientation,
  margin: prefs.value.margin,
  scale: prefs.value.scale,
  cropMarks: prefs.value.cropMarks,
}))

/** Text fields print this page's own number */
const fieldContextFor = (page: number): FieldContext => ({
  title: '',
  ...getFieldContext(),
  pageNumber: page + 1,
  pageCount: templates.value.length,
})

const layoutFor = (template: Partial<Template>): SheetLayout =>
  computeSheetLayout(designSizeMm(getTemplateArtboardSize(template)), layoutOptions.value)

const formatMm = (value: number) => `${Math.round(value)}`

const paperOptions = computed(() => {
  const template = templates.value[previewPage.value] ?? templates.value[0]
  const design = template ? designSizeMm(getTemplateArtboardSize(template)) : null
  return [
    { value: 'design' as PaperSizeId, label: design ? `Design size · ${formatMm(design.width)} × ${formatMm(design.height)} mm` : 'Design size' },
    ...(Object.entries(PAPER_SIZES) as [Exclude<PaperSizeId, 'design'>, typeof PAPER_SIZES.a4][]).map(([value, paper]) => ({
      value: value as PaperSizeId,
      label: `${paper.label} · ${formatMm(paper.width)} × ${formatMm(paper.height)} mm`,
    })),
  ]
})

// ─── Preview ─────────────────────────────────────────────────

const previewBox = ref<HTMLElement>()
const { width: boxWidth, height: boxHeight } = useElementSize(previewBox)
const previewPos = ref(0)
const previewPage = computed(() => selectedPages.value[Math.min(previewPos.value, selectedPages.value.length - 1)] ?? templateIndex.value)

watch(selectedPages, (pages) => {
  if (previewPos.value > pages.length - 1) previewPos.value = Math.max(0, pages.length - 1)
})

const preview = computed(() => {
  const template = templates.value[previewPage.value]
  if (!template || !selectedPages.value.length || !boxWidth.value || !boxHeight.value) return null
  const layout = layoutFor(template)
  // mm → preview px, leaving a little air around the sheet
  const k = Math.min(boxWidth.value / layout.sheet.width, boxHeight.value / layout.sheet.height) * 0.94
  const width = layout.sheet.width * k
  const height = layout.sheet.height * k
  return {
    layout,
    k,
    sheetBox: { x: (boxWidth.value - width) / 2, y: (boxHeight.value - height) / 2, width, height },
    imageInClip: { ...layout.image, x: layout.image.x - layout.clip.x, y: layout.image.y - layout.clip.y },
    marks: prefs.value.cropMarks ? cropMarkLines(layout.trim) : [],
  }
})

const scaled = (box: Box): Box => {
  const k = preview.value?.k ?? 1
  return { x: box.x * k, y: box.y * k, width: box.width * k, height: box.height * k }
}
const px = (box: Box) => ({ left: `${box.x}px`, top: `${box.y}px`, width: `${box.width}px`, height: `${box.height}px` })

const sheetLabel = computed(() => {
  const layout = preview.value?.layout
  if (!layout) return ''
  const paper = designPaper.value ? 'Design size' : PAPER_SIZES[prefs.value.paper as Exclude<PaperSizeId, 'design'>].label
  return `${paper} ${layout.landscape ? 'landscape' : 'portrait'} · ${formatMm(layout.sheet.width)} × ${formatMm(layout.sheet.height)} mm`
})

// Rendered previews per page and background setting, as object URLs
const previewUrls = ref<Record<string, string>>({})
const previewPending = ref(new Set<string>())
// Bumped on close, so a render that finishes after closing is thrown away
let previewGeneration = 0

const previewKey = computed(() => `${previewPage.value}:${prefs.value.background}`)
const previewUrl = computed(() => previewUrls.value[previewKey.value])
const previewLoading = computed(() => !!selectedPages.value.length && !previewUrl.value && previewPending.value.has(previewKey.value))

const renderPreview = async (page: number, background: boolean) => {
  const key = `${page}:${background}`
  const template = templates.value[page]
  if (!template || previewUrls.value[key] || previewPending.value.has(key)) return
  const generation = previewGeneration
  previewPending.value = new Set(previewPending.value).add(key)
  try {
    const size = getTemplateArtboardSize(template)
    const scale = Math.min(1, PREVIEW_MAX_SIDE_PX / Math.max(size.width, size.height))
    const blob = await renderPrintPage(template, { scale, background, fieldContext: fieldContextFor(page) })
    const url = URL.createObjectURL(blob)
    if (generation !== previewGeneration) URL.revokeObjectURL(url)
    else previewUrls.value = { ...previewUrls.value, [key]: url }
  } catch (error) {
    console.error('Print preview failed:', error)
  } finally {
    const pending = new Set(previewPending.value)
    pending.delete(key)
    previewPending.value = pending
  }
}

watch([printDialogOpen, previewPage, () => prefs.value.background], ([open]) => {
  if (open && selectedPages.value.length) renderPreview(previewPage.value, prefs.value.background)
})

// ─── Printers ────────────────────────────────────────────────

const printers = ref<PrinterSummary[]>([])
const printersLoading = ref(false)

/** The remembered printer if it is still installed, else the system default */
const selectedPrinter = computed({
  get: () => {
    if (printers.value.some((printer) => printer.name === prefs.value.printer)) return prefs.value.printer
    return printers.value.find((printer) => printer.isDefault)?.name ?? printers.value[0]?.name ?? ''
  },
  set: (name: string) => { prefs.value.printer = name },
})

const loadPrinters = async () => {
  if (!window.electron?.print) return
  printersLoading.value = true
  try {
    printers.value = await window.electron.print.getPrinters()
  } catch (error) {
    console.error('Could not list printers:', error)
    printers.value = []
  } finally {
    printersLoading.value = false
  }
}

// ─── Open / close ────────────────────────────────────────────

watch(printDialogOpen, (open) => {
  if (open) {
    // Print what is on screen, including edits not yet synced to the page list
    templatesStore.syncCanvasToTemplate()
    // A stored value from an older version must not break the layout
    if (prefs.value.paper !== 'design' && !(prefs.value.paper in PAPER_SIZES)) prefs.value.paper = defaultPaper()
    if (!(prefs.value.margin in MARGIN_MM)) prefs.value.margin = 'normal'
    if (!(prefs.value.quality in QUALITY_DPI)) prefs.value.quality = 'normal'
    previewPos.value = pageMode.value === 'all' ? templateIndex.value : 0
    if (native) loadPrinters()
  } else {
    previewGeneration++
    Object.values(previewUrls.value).forEach((url) => URL.revokeObjectURL(url))
    previewUrls.value = {}
  }
})

// ─── Print ───────────────────────────────────────────────────

const printing = ref(false)
const progress = ref({ done: 0, total: 0, sending: false })

const canPrint = computed(() => !printing.value && selectedPages.value.length > 0)

const progressLabel = computed(() => progress.value.sending
  ? 'Printing…'
  : `Rendering ${Math.min(progress.value.done + 1, progress.value.total)}/${progress.value.total}`)

const summary = computed(() => {
  const sheets = selectedPages.value.length
  if (!sheets) return 'Nothing to print'
  const pages = `${sheets} ${sheets === 1 ? 'page' : 'pages'}`
  const copiesText = native && copies.value > 1 ? ` × ${copies.value} copies` : ''
  return `${pages}${copiesText} · ${QUALITY_DPI[prefs.value.quality]} dpi${prefs.value.color === 'grayscale' ? ' · black & white' : ''}`
})

const print = async (useSystemDialog: boolean) => {
  if (!canPrint.value) return
  printing.value = true
  const pages = [...selectedPages.value]
  progress.value = { done: 0, total: pages.length, sending: false }
  try {
    templatesStore.syncCanvasToTemplate()
    const dpi = QUALITY_DPI[prefs.value.quality]
    const sheets: RenderedSheet[] = []
    // One page at a time: full-resolution bitmaps are large
    for (const page of pages) {
      const template = templates.value[page]
      const layout = layoutFor(template)
      const scale = renderScale(getTemplateArtboardSize(template), layout.image, dpi)
      sheets.push({ layout, image: await renderPrintPage(template, { scale, background: prefs.value.background, fieldContext: fieldContextFor(page) }) })
      progress.value = { ...progress.value, done: progress.value.done + 1 }
    }

    progress.value = { ...progress.value, sending: true }
    const first = sheets[0].layout
    const result = await printSheets(
      sheets,
      { grayscale: prefs.value.color === 'grayscale', cropMarks: prefs.value.cropMarks },
      {
        printer: selectedPrinter.value,
        copies: clampCopies(copies.value),
        collate: prefs.value.collate,
        duplex: prefs.value.duplex,
        color: prefs.value.color === 'color',
        pageSize: nativePageSize(prefs.value.paper, first.sheet),
        landscape: first.landscape,
        silent: !useSystemDialog,
      },
    )

    if (result.success) {
      if (native && !useSystemDialog) {
        const printer = printers.value.find((p) => p.name === selectedPrinter.value)
        toast({ title: 'Sent to printer', description: `${summary.value} → ${printer?.displayName ?? 'default printer'}` })
      }
      printDialogOpen.value = false
    } else if (!result.canceled) {
      toast({ title: 'Print failed', description: result.error || 'The printer did not accept the job.', variant: 'destructive' })
    }
  } catch (error) {
    console.error('Print failed:', error)
    toast({ title: 'Print failed', description: String(error), variant: 'destructive' })
  } finally {
    printing.value = false
  }
}
</script>
