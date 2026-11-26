<template>
  <!--
    The Download panel, the body of a settings popover (see PropPopover): the
    format on a segmented track, that format's settings as label-left rows,
    which pages and what file name, then the export. Sections are split by
    hairlines like the inspector's other popovers. Settings are remembered.
  -->
  <div class="divide-y divide-prop-divider">
    <!-- Format -->
    <div class="px-4 py-3">
      <div :class="SEGMENTED_CLASS" role="tablist" aria-label="Export format">
        <button
          v-for="tab in TABS"
          :key="tab.key"
          type="button"
          role="tab"
          :class="SEGMENT_CLASS"
          :title="tab.title"
          :aria-selected="format === tab.key"
          :data-active="format === tab.key || undefined"
          @click="format = tab.key"
        >{{ tab.label }}</button>
      </div>
    </div>

    <!-- ─── Image ─── -->
    <template v-if="format === 'image'">
      <div :class="POPOVER_SECTION_CLASS">
        <PropRow label="File type" :icon="FileImage">
          <PropSelect v-model="prefs.imageFormat" :options="IMAGE_FORMAT_OPTIONS" aria-label="File type" />
        </PropRow>
        <ExportSizes
          :sizes="parsedSizes"
          :dimensions="sizeDimensions"
          @add="addSize"
          @remove="removeSize"
          @scale="setSizeScale"
          @suffix="setSizeSuffix"
        />
        <PropRow v-if="formatInfo.quality" label="Quality" :icon="Gauge">
          <PropSlider v-model="prefs.quality" :min="0.1" :max="1" :step="0.01" :multiplier="100" suffix="%" aria-label="Quality" />
        </PropRow>
        <PropRow v-if="formatInfo.dpi" label="DPI" :icon="Printer">
          <PropSelect v-model="dpiString" :options="DPI_SELECT_OPTIONS" aria-label="DPI" />
        </PropRow>
      </div>

      <div :class="POPOVER_SECTION_CLASS">
        <PropRow label="Background" :icon="PaintBucket">
          <PropSelect v-model="backgroundChoice" :options="backgroundOptions" aria-label="Background" />
        </PropRow>
        <PropRow v-if="prefs.background === 'color'" label="Matte" :icon="Palette">
          <PropColor label="Matte color" :model-value="prefs.backgroundColor" @update:model-value="(c: string) => (prefs.backgroundColor = c)" />
        </PropRow>
        <PropRow v-if="scope !== 'selection'" label="Bleed" :icon="SquareDashed">
          <div :class="SEGMENTED_CLASS" class="flex-1">
            <button type="button" :class="SEGMENT_CLASS" title="Keep the bleed around the page" :data-active="prefs.bleed === 'include' || undefined" @click="prefs.bleed = 'include'">Include</button>
            <button type="button" :class="SEGMENT_CLASS" title="Cut to the trim line" :data-active="prefs.bleed === 'trim' || undefined" @click="prefs.bleed = 'trim'">Trim</button>
          </div>
        </PropRow>
        <PropRow label="Color" :icon="Contrast">
          <div :class="SEGMENTED_CLASS" class="flex-1">
            <button type="button" :class="SEGMENT_CLASS" :data-active="prefs.color === 'color' || undefined" @click="prefs.color = 'color'">Color</button>
            <button type="button" :class="SEGMENT_CLASS" :data-active="prefs.color === 'grayscale' || undefined" @click="prefs.color = 'grayscale'">Grayscale</button>
          </div>
        </PropRow>
        <PropRow v-if="scope !== 'selection'" label="Resampling" :icon="Grid3x3">
          <div :class="SEGMENTED_CLASS" class="flex-1">
            <button type="button" :class="SEGMENT_CLASS" title="Smooth edges when scaling" :data-active="prefs.smoothing || undefined" @click="prefs.smoothing = true">Smooth</button>
            <button type="button" :class="SEGMENT_CLASS" title="Hard pixel edges, for pixel art and QR codes" :data-active="!prefs.smoothing || undefined" @click="prefs.smoothing = false">Pixel</button>
          </div>
        </PropRow>
      </div>
    </template>

    <!-- ─── SVG ─── -->
    <div v-else-if="format === 'svg'" :class="POPOVER_SECTION_CLASS">
      <p :class="HINT_CLASS">Vector export with editable paths.</p>
      <template v-if="scope !== 'selection'">
        <PropRow label="Background" :icon="PaintBucket">
          <template #trailing>
            <Switch v-model:checked="prefs.svgBackground" :class="SMALL_SWITCH_CLASS" aria-label="Include the page background" />
          </template>
        </PropRow>
        <PropRow label="Bleed" :icon="SquareDashed">
          <div :class="SEGMENTED_CLASS" class="flex-1">
            <button type="button" :class="SEGMENT_CLASS" :data-active="prefs.bleed === 'include' || undefined" @click="prefs.bleed = 'include'">Include</button>
            <button type="button" :class="SEGMENT_CLASS" :data-active="prefs.bleed === 'trim' || undefined" @click="prefs.bleed = 'trim'">Trim</button>
          </div>
        </PropRow>
      </template>
      <PropRow label="Minify" :icon="Minimize2">
        <template #trailing>
          <Switch v-model:checked="prefs.svgMinify" :class="SMALL_SWITCH_CLASS" aria-label="Minify the SVG" />
        </template>
      </PropRow>
    </div>

    <!-- ─── PDF ─── -->
    <template v-else-if="format === 'pdf'">
      <div :class="POPOVER_SECTION_CLASS">
        <p :class="HINT_CLASS">Pages look exactly like the canvas. Text stays searchable and links stay clickable.</p>
        <PropRow label="Type" :icon="FileText">
          <div :class="SEGMENTED_CLASS" class="flex-1">
            <button type="button" :class="SEGMENT_CLASS" title="Sized for screens, small files" :data-active="prefs.pdfKind === 'standard' || undefined" @click="setPdfKind('standard')">Standard</button>
            <button type="button" :class="SEGMENT_CLASS" title="Real page size, print resolution, bleed and crop marks" :data-active="prefs.pdfKind === 'print' || undefined" @click="setPdfKind('print')">Print</button>
          </div>
        </PropRow>
        <PropRow label="Resolution" :icon="Printer">
          <PropSelect v-model="pdfDpiString" :options="pdfDpiOptions" aria-label="Resolution" />
        </PropRow>
        <PropRow label="Images" :icon="FileImage">
          <div :class="SEGMENTED_CLASS" class="flex-1">
            <button type="button" :class="SEGMENT_CLASS" title="Lossless, larger files" :data-active="prefs.pdfCompression === 'png' || undefined" @click="prefs.pdfCompression = 'png'">Lossless</button>
            <button type="button" :class="SEGMENT_CLASS" title="JPEG, much smaller files" :data-active="prefs.pdfCompression === 'jpeg' || undefined" @click="prefs.pdfCompression = 'jpeg'">Compact</button>
          </div>
        </PropRow>
        <PropRow v-if="prefs.pdfCompression === 'jpeg'" label="Quality" :icon="Gauge">
          <PropSlider v-model="prefs.pdfQuality" :min="0.1" :max="1" :step="0.01" :multiplier="100" suffix="%" aria-label="Image quality" />
        </PropRow>
        <PropRow label="Color" :icon="Contrast">
          <div :class="SEGMENTED_CLASS" class="flex-1">
            <button type="button" :class="SEGMENT_CLASS" :data-active="prefs.pdfColor === 'color' || undefined" @click="prefs.pdfColor = 'color'">Color</button>
            <button type="button" :class="SEGMENT_CLASS" :data-active="prefs.pdfColor === 'grayscale' || undefined" @click="prefs.pdfColor = 'grayscale'">Grayscale</button>
          </div>
        </PropRow>
        <PropRow label="Bleed" :icon="SquareDashed">
          <div :class="SEGMENTED_CLASS" class="flex-1">
            <button type="button" :class="SEGMENT_CLASS" :data-active="prefs.pdfBleed === 'include' || undefined" @click="prefs.pdfBleed = 'include'">Include</button>
            <button type="button" :class="SEGMENT_CLASS" :data-active="prefs.pdfBleed === 'trim' || undefined" @click="prefs.pdfBleed = 'trim'">Trim</button>
          </div>
        </PropRow>
        <PropRow label="Crop marks" :icon="Crop">
          <template #trailing>
            <Switch v-model:checked="prefs.pdfCropMarks" :class="SMALL_SWITCH_CLASS" aria-label="Crop marks" />
          </template>
        </PropRow>
        <PropRow label="Background" :icon="PaintBucket">
          <template #trailing>
            <Switch v-model:checked="prefs.pdfBackground" :class="SMALL_SWITCH_CLASS" aria-label="Page background (off prints on white)" />
          </template>
        </PropRow>
      </div>
      <div :class="POPOVER_SECTION_CLASS">
        <PropRow label="Author" :icon="User">
          <input v-model="prefs.author" type="text" :class="TEXT_INPUT_CLASS" placeholder="Optional" aria-label="Author" @keydown.stop />
        </PropRow>
        <PropRow label="Password" :icon="Lock">
          <input v-model="password" type="password" autocomplete="new-password" :class="TEXT_INPUT_CLASS" placeholder="None" aria-label="Password to open the PDF" @keydown.stop />
        </PropRow>
      </div>
    </template>

    <!-- ─── PowerPoint ─── -->
    <div v-else-if="format === 'pptx'" :class="POPOVER_SECTION_CLASS">
      <p :class="HINT_CLASS">Each page becomes a slide. Text, shapes and photos stay editable; effects, charts and tables come out as pictures that look exactly like the canvas.</p>
      <PropRow label="Custom fonts" :icon="Type">
        <span class="truncate text-[11px] text-prop-dim" title="Text in fonts PowerPoint may not have becomes an image, so it looks the same everywhere">As images</span>
        <template #trailing>
          <Switch :checked="rasterizeFonts" :class="SMALL_SWITCH_CLASS" aria-label="Turn text in custom fonts into images" @update:checked="setRasterizeFonts" />
        </template>
      </PropRow>
      <PropRow label="Author" :icon="User">
        <input v-model="prefs.author" type="text" :class="TEXT_INPUT_CLASS" placeholder="Optional" aria-label="Author" @keydown.stop />
      </PropRow>
    </div>

    <!-- ─── JSON ─── -->
    <div v-else :class="POPOVER_SECTION_CLASS">
      <p :class="HINT_CLASS">Full page data for backup and transfer. Each page is a file you can import again.</p>
      <PropRow label="Pretty print" :icon="Braces">
        <template #trailing>
          <Switch v-model:checked="prefs.jsonPretty" :class="SMALL_SWITCH_CLASS" aria-label="Indent the JSON" />
        </template>
      </PropRow>
    </div>

    <!-- ─── Pages and file ─── -->
    <div :class="POPOVER_SECTION_CLASS">
      <PropRow label="Export" :icon="Files">
        <PropSelect v-model="scopeChoice" :options="scopeOptions" aria-label="What to export" />
      </PropRow>
      <template v-if="scope === 'custom'">
        <PropRow indent>
          <input
            v-model="prefs.range"
            type="text"
            :class="[TEXT_INPUT_CLASS, rangeError && '!border-red-500/60']"
            placeholder="e.g. 1-3, 5"
            aria-label="Pages to export"
            @keydown.stop
          />
        </PropRow>
        <PropRow v-if="rangeError" indent>
          <p class="text-[11px] leading-4 text-red-500">{{ rangeError }}</p>
        </PropRow>
      </template>
      <PropRow label="File name" :icon="FileText">
        <input v-model="prefs.fileName" type="text" :class="TEXT_INPUT_CLASS" :placeholder="projectName()" aria-label="File name" @keydown.stop />
      </PropRow>
      <template v-if="multiFile && (format === 'image' || format === 'svg' || format === 'json')">
        <PropRow label="Save as" :icon="FolderArchive">
          <div :class="SEGMENTED_CLASS" class="flex-1">
            <button type="button" :class="SEGMENT_CLASS" :data-active="prefs.packaging === 'zip' || undefined" @click="prefs.packaging = 'zip'">ZIP</button>
            <button type="button" :class="SEGMENT_CLASS" :data-active="prefs.packaging === 'files' || undefined" @click="prefs.packaging = 'files'">Separate</button>
          </div>
        </PropRow>
        <p v-if="prefs.packaging === 'files' && isDesktop" :class="HINT_CLASS">You’ll be asked where to save each of the {{ outputCount }} files.</p>
      </template>
    </div>

    <!-- ─── Export ─── -->
    <div class="space-y-2 px-4 py-3">
      <div v-if="busy" class="space-y-1.5">
        <div class="flex items-center justify-between text-[11px] text-prop-label">
          <span>Exporting…</span>
          <span class="font-mono text-[10px] tabular-nums">{{ progress }}%</span>
        </div>
        <div class="h-1 w-full overflow-hidden rounded-full bg-prop-active">
          <div class="h-full rounded-full bg-prop-accent transition-all" :style="{ width: `${progress}%` }"></div>
        </div>
      </div>
      <p v-else-if="blocked" class="text-[11px] leading-4 text-red-500">{{ blocked }}</p>
      <p v-else-if="summary" class="truncate text-[11px] leading-4 text-prop-label" :title="summary">{{ summary }}</p>

      <div class="flex items-center gap-2">
        <button
          v-if="canCopy"
          type="button"
          :class="TEXT_BUTTON_CLASS"
          class="h-7 shrink-0 px-2.5"
          :disabled="busy || !!blocked"
          :title="format === 'image' ? 'Copy the first image as PNG' : `Copy the ${format === 'svg' ? 'SVG code' : 'JSON'}`"
          @click="copy"
        ><Copy /><span>Copy</span></button>
        <Button
          :class="cn('h-7 flex-1 gap-1.5 rounded-[5px] text-[11px] [&_svg]:size-3.5 [&_svg]:stroke-[1.5]', RED_FILL_CLASS)"
          :disabled="busy || !!blocked"
          @click="run"
        >
          <Download />
          {{ exportLabel }}
        </Button>
      </div>
    </div>
  </div>
</template>

<script lang="ts" setup>
import { computed } from 'vue'
import {
  Braces, Contrast, Copy, Crop, Download, FileImage, FileText, Files, FolderArchive, Gauge, Grid3x3, Lock, Minimize2,
  PaintBucket, Palette, Printer, SquareDashed, Type, User,
} from 'lucide-vue-next'
import { Button } from '@/components/ui/button'
import { Switch } from '@/components/ui/switch'
import {
  PropColor, PropRow, PropSelect, PropSlider,
  HINT_CLASS, POPOVER_SECTION_CLASS, RED_FILL_CLASS, SEGMENTED_CLASS, SEGMENT_CLASS, SMALL_SWITCH_CLASS, TEXT_BUTTON_CLASS, TEXT_INPUT_CLASS,
} from '@/components/PropertyPanel'
import { cn } from '@/lib/utils'
import { isDesktop } from '@/platform/env'
import {
  DPI_OPTIONS, PDF_DEFAULT_DPI, PDF_DPI_OPTIONS, RASTER_FORMATS, fileCountLabel,
  type BackgroundMode, type ExportFormat, type PageScope, type PdfKind, type RasterFormat,
} from '@/utils/export/exportOptions'
import { canEncodeWebP } from '@/utils/export/encodeImage'
import ExportSizes from './ExportSizes.vue'
import { useDownload } from './useDownload'

const {
  prefs, password, rasterizeFonts, setRasterizeFonts,
  format, pageCount, canExportSelection, scope, pages, rangeError, projectName,
  parsedSizes, sizeDimensions, addSize, removeSize, setSizeScale, setSizeSuffix,
  outputCount, multiFile, blocked,
  progress, busy, run, canCopy, copy,
} = useDownload()


const TABS: { key: ExportFormat; label: string; title: string }[] = [
  { key: 'image', label: 'Image', title: 'PNG, JPG, WebP or TIFF' },
  { key: 'svg', label: 'SVG', title: 'Scalable vector graphics' },
  { key: 'pdf', label: 'PDF', title: 'For sharing and print' },
  { key: 'pptx', label: 'PPT', title: 'PowerPoint slides' },
  { key: 'json', label: 'JSON', title: 'Editable page data' },
]

// WebP only where the engine can write it (not every WebKit build can)
const IMAGE_FORMAT_OPTIONS = (Object.entries(RASTER_FORMATS) as [RasterFormat, (typeof RASTER_FORMATS)[RasterFormat]][])
  .filter(([value]) => value !== 'webp' || canEncodeWebP())
  .map(([value, info]) => ({ value, label: info.label }))
if (prefs.value.imageFormat === 'webp' && !canEncodeWebP()) prefs.value.imageFormat = 'png'

const DPI_LABELS: Record<number, string> = { 72: 'Screen', 96: 'Web', 150: 'Draft print', 300: 'Print', 600: 'High-res print' }
const DPI_SELECT_OPTIONS = DPI_OPTIONS.map((dpi) => ({ value: String(dpi), label: `${dpi} · ${DPI_LABELS[dpi]}` }))

const formatInfo = computed(() => RASTER_FORMATS[prefs.value.imageFormat])

const dpiString = computed({
  get: () => String(prefs.value.dpi),
  set: (value: string) => { prefs.value.dpi = Number(value) || 300 },
})

// ─── Background ───

const backgroundOptions = computed(() => [
  { value: 'page', label: scope.value === 'selection' ? 'None' : 'Page background' },
  ...(formatInfo.value.alpha && scope.value !== 'selection' ? [{ value: 'transparent', label: 'Transparent' }] : []),
  { value: 'color', label: 'Solid color' },
])
/** A choice the current format can't do (transparent JPG) shows as the page background */
const backgroundChoice = computed({
  get: () => (backgroundOptions.value.some((option) => option.value === prefs.value.background) ? prefs.value.background : 'page'),
  set: (value: string) => { prefs.value.background = value as BackgroundMode },
})

// ─── PDF ───

const pdfDpiOptions = computed(() => PDF_DPI_OPTIONS[prefs.value.pdfKind].map((dpi) => ({ value: String(dpi), label: `${dpi} DPI` })))
const pdfDpiString = computed({
  get: () => String(prefs.value.pdfDpi),
  set: (value: string) => { prefs.value.pdfDpi = Number(value) || PDF_DEFAULT_DPI[prefs.value.pdfKind] },
})
const setPdfKind = (kind: PdfKind) => {
  if (prefs.value.pdfKind === kind) return
  prefs.value.pdfKind = kind
  if (!PDF_DPI_OPTIONS[kind].includes(prefs.value.pdfDpi)) prefs.value.pdfDpi = PDF_DEFAULT_DPI[kind]
}

// ─── Pages ───

const scopeOptions = computed(() => [
  { value: 'current', label: 'Current page' },
  { value: 'all', label: `All pages (${pageCount.value})` },
  { value: 'custom', label: 'Page range…' },
  ...(canExportSelection.value ? [{ value: 'selection', label: 'Selection' }] : []),
])
const scopeChoice = computed({
  get: () => scope.value,
  set: (value: string) => { prefs.value.pages = value as PageScope },
})

// ─── Summary and button ───

const summary = computed(() => {
  const count = outputCount.value
  const zip = multiFile.value && prefs.value.packaging === 'zip' && ['image', 'svg', 'json'].includes(format.value)
  const files = count > 1 ? `${fileCountLabel(count)}${zip ? ' in a ZIP' : ''}` : ''
  if (format.value === 'image') {
    const first = sizeDimensions.value[0]
    const dims = first ? `${first.width} × ${first.height} px` : ''
    return [dims, files].filter(Boolean).join(' · ')
  }
  const pageTotal = pages.value?.length ?? 0
  if (format.value === 'pdf') return `${pageTotal} ${pageTotal === 1 ? 'page' : 'pages'}${password.value ? ' · password protected' : ''}`
  if (format.value === 'pptx') return `${pageTotal} ${pageTotal === 1 ? 'slide' : 'slides'}`
  return files
})

const exportLabel = computed(() => {
  const count = outputCount.value
  if (count > 1 && ['image', 'svg', 'json'].includes(format.value)) return `Export ${count} files`
  if (format.value === 'image') return `Export ${formatInfo.value.label}`
  return `Export ${{ svg: 'SVG', pdf: 'PDF', pptx: 'PPTX', json: 'JSON' }[format.value as Exclude<ExportFormat, 'image'>]}`
})
</script>
