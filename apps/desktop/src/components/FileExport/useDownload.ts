import { computed, ref } from 'vue'
import { storeToRefs } from 'pinia'
import { useLocalStorage } from '@vueuse/core'
import { saveAs } from '@/platform/files'
import type { FabricObject } from 'fabric'
import { useMainStore, useTemplatesStore } from '@/store'
import { toast } from '@/components/ui/toast'
import useCanvas from '@/views/Canvas/useCanvas'
import useCanvasExport from '@/hooks/useCanvasExport'
import { getFieldContext, type FieldContext } from '@/extension/text/textFields'
import { serializeProjectTemplates } from '@/utils/serializeProject'
import type { Template } from '@/types/canvas'
import type { ExportTypes } from '@/types/common'
import {
  DEFAULT_EXPORT_PREFERENCES, RASTER_FORMATS,
  buildFileName, clampScale, dedupeNames, defaultSuffix, outputSize, pageLabel, parseScaleSpec, resolvePages,
  sanitizeFileName, scaleFor,
  type Area, type BackgroundMode, type ExportFormat, type ExportPreferences, type ScaleSpec,
} from '@/utils/export/exportOptions'
import {
  minifySVG, pageArea, preloadTemplateFonts, renderPageSVG, renderSelectionBitmap, renderSelectionSVG,
  selectionArea, withPageBitmap,
} from '@/utils/export/renderPage'
import { encodeCanvas, flattenCanvas, grayscaleCanvas } from '@/utils/export/encodeImage'

interface ExportFile {
  name: string
  blob: Blob
}

/** Pre-rendered outputs (images, SVG) are already compressed; text formats zip well */
const ZIP_DEFLATE = /\.(svg|json|tif)$/i

const PPT_FONTS_KEY = 'pptRasterizeFonts'

/** Browsers drop downloads fired back to back; space them out a little */
const pause = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

/**
 * Everything behind the Download panel: its remembered settings, what the
 * current settings will produce, and running the export.
 */
export function useDownload() {
  const mainStore = useMainStore()
  const templatesStore = useTemplatesStore()
  const { exportType, canvasObject } = storeToRefs(mainStore)
  const { templates, templateIndex } = storeToRefs(templatesStore)
  const { getJSONData } = useCanvasExport()

  // Remembered between exports, like a pro editor's last-used export settings
  const prefs = useLocalStorage<ExportPreferences>('euclid-export-preferences', DEFAULT_EXPORT_PREFERENCES, { mergeDefaults: true })
  if (!Array.isArray(prefs.value.sizes) || !prefs.value.sizes.length) prefs.value.sizes = [...DEFAULT_EXPORT_PREFERENCES.sizes]
  /** Never stored */
  const password = ref('')
  const rasterizeFonts = ref(readFlag(PPT_FONTS_KEY, true))
  const setRasterizeFonts = (value: boolean) => {
    rasterizeFonts.value = value
    try { localStorage.setItem(PPT_FONTS_KEY, String(value)) } catch { /* private mode */ }
  }

  const progress = ref<number | null>(null)
  const busy = computed(() => progress.value !== null)

  // ─── What is being exported ────────────────────────────────

  const format = computed<ExportFormat>({
    get: () => (exportType.value || 'image') as ExportFormat,
    set: (value) => mainStore.setExportType(value as ExportTypes),
  })

  const pageCount = computed(() => templates.value.length)
  const hasSelection = computed(() => !!canvasObject.value)
  /** Selections export as images and SVG */
  const canExportSelection = computed(() => hasSelection.value && (format.value === 'image' || format.value === 'svg'))
  const scope = computed(() => (prefs.value.pages === 'selection' && !canExportSelection.value ? 'current' : prefs.value.pages))

  const pages = computed(() => resolvePages(scope.value, prefs.value.range, pageCount.value, templateIndex.value))
  const rangeError = computed(() => scope.value === 'custom' && prefs.value.range.trim() && !pages.value
    ? `Use page numbers from 1 to ${pageCount.value}, like 1-3, 5`
    : null)

  const projectName = () => getFieldContext()?.title?.trim() || 'euclid'
  const baseName = computed(() => sanitizeFileName(prefs.value.fileName || projectName()))

  // ─── Image sizes ───────────────────────────────────────────

  const parsedSizes = computed(() => prefs.value.sizes.map((size) => ({ ...size, spec: parseScaleSpec(size.scale) })))
  const validSizes = computed(() => parsedSizes.value.filter((size): size is typeof size & { spec: ScaleSpec } => !!size.spec))

  const activeObject = (): FabricObject | null => {
    const [canvas] = useCanvas()
    return (canvas?.getActiveObject() as FabricObject | undefined) ?? null
  }

  /** The area the size preview measures: the selection, or the first page being exported */
  const previewArea = computed<Area | null>(() => {
    if (scope.value === 'selection') {
      void canvasObject.value // re-measure when the selection changes
      const object = activeObject()
      return object ? selectionArea(object) : null
    }
    const template = templates.value[pages.value?.[0] ?? templateIndex.value]
    return template ? pageArea(template, prefs.value.bleed) : null
  })

  /** Pixel size each export size gives, for the preview next to it ("1920 × 1080") */
  const sizeDimensions = computed(() => parsedSizes.value.map((size) => {
    const area = previewArea.value
    if (!size.spec || !area) return null
    const wanted = scaleFor(size.spec, area)
    const scale = clampScale(area, wanted)
    return { ...outputSize(area, scale), capped: scale < wanted - 1e-9 }
  }))

  const addSize = () => {
    const used = new Set(prefs.value.sizes.map((size) => size.scale))
    const scale = ['2x', '3x', '4x', '0.5x', '1x'].find((candidate) => !used.has(candidate)) ?? '2x'
    prefs.value.sizes = [...prefs.value.sizes, { id: `size-${Date.now()}`, scale, suffix: defaultSuffix(scale) }]
  }
  const removeSize = (id: string) => {
    if (prefs.value.sizes.length > 1) prefs.value.sizes = prefs.value.sizes.filter((size) => size.id !== id)
  }
  /** A new scale also updates a suffix that was still the automatic one */
  const setSizeScale = (id: string, scale: string) => {
    prefs.value.sizes = prefs.value.sizes.map((size) => size.id !== id ? size : {
      ...size,
      scale,
      suffix: size.suffix === defaultSuffix(size.scale) ? defaultSuffix(scale) : size.suffix,
    })
  }
  const setSizeSuffix = (id: string, suffix: string) => {
    prefs.value.sizes = prefs.value.sizes.map((size) => (size.id === id ? { ...size, suffix } : size))
  }

  // ─── What the export will produce ──────────────────────────

  const effectiveBackground = computed<BackgroundMode>(() =>
    prefs.value.background === 'transparent' && !RASTER_FORMATS[prefs.value.imageFormat].alpha ? 'page' : prefs.value.background)

  const outputCount = computed(() => {
    const pageTotal = scope.value === 'selection' ? 1 : (pages.value?.length ?? 0)
    if (format.value === 'image') return pageTotal * validSizes.value.length
    if (format.value === 'svg' || format.value === 'json') return pageTotal
    return pageTotal ? 1 : 0
  })
  const multiFile = computed(() => outputCount.value > 1)

  const blocked = computed(() => {
    if (scope.value === 'selection' && !hasSelection.value) return 'Select something on the page first'
    if (!pages.value?.length) return rangeError.value ?? 'Choose the pages to export'
    if (format.value === 'image' && validSizes.value.length !== parsedSizes.value.length) return 'Fix the export sizes: use 2x, 1920w or 1080h'
    return null
  })

  // ─── Running it ────────────────────────────────────────────

  const fieldContextFor = (page: number): FieldContext => ({
    title: '',
    ...getFieldContext(),
    pageNumber: page + 1,
    pageCount: pageCount.value,
  })

  /** The pages to export, with the editor's unsaved changes written into the current one */
  const pageTemplates = async (firstOnly = false): Promise<{ index: number; template: Template }[]> => {
    templatesStore.syncCanvasToTemplate()
    const indices = (pages.value ?? []).slice(0, firstOnly ? 1 : undefined)
    const list = indices.map((index) => ({ index, template: templates.value[index] })).filter((page) => !!page.template)
    await preloadTemplateFonts(list.map((page) => page.template))
    return list
  }

  const finishBitmap = async (bitmap: HTMLCanvasElement, matte?: string) => {
    const p = prefs.value
    const info = RASTER_FORMATS[p.imageFormat]
    if (p.color === 'grayscale') grayscaleCanvas(bitmap)
    if (matte) flattenCanvas(bitmap, matte)
    // No alpha in JPG: see-through areas go white rather than black
    if (!info.alpha) flattenCanvas(bitmap, '#ffffff')
    return encodeCanvas(bitmap, p.imageFormat, { quality: p.quality, dpi: p.dpi })
  }

  const step = (done: number, total: number) => { progress.value = Math.round((done / Math.max(1, total)) * 100) }

  async function imageFiles(): Promise<ExportFile[]> {
    const p = prefs.value
    const ext = RASTER_FORMATS[p.imageFormat].ext
    const files: ExportFile[] = []

    if (scope.value === 'selection') {
      const object = activeObject()
      if (!object) throw new Error('Select something on the page first')
      const area = selectionArea(object)
      for (const [i, size] of validSizes.value.entries()) {
        const bitmap = renderSelectionBitmap(object, clampScale(area, scaleFor(size.spec, area)))
        const blob = await finishBitmap(bitmap, p.background === 'color' ? p.backgroundColor : undefined)
        files.push({ name: buildFileName({ base: `${baseName.value}-selection`, suffix: size.suffix, ext }), blob })
        step(i + 1, validSizes.value.length)
      }
      return files
    }

    const list = await pageTemplates()
    const total = list.length * validSizes.value.length
    for (const { index, template } of list) {
      const area = pageArea(template, p.bleed)
      for (const size of validSizes.value) {
        const blob = await withPageBitmap(template, {
          area,
          scale: clampScale(area, scaleFor(size.spec, area)),
          background: effectiveBackground.value,
          backgroundColor: p.backgroundColor,
          smoothing: p.smoothing,
          fieldContext: fieldContextFor(index),
        }, (bitmap) => finishBitmap(bitmap))
        files.push({
          name: buildFileName({ base: baseName.value, page: list.length > 1 ? pageLabel(index, pageCount.value) : undefined, suffix: size.suffix, ext }),
          blob,
        })
        step(files.length, total)
      }
    }
    return files
  }

  async function svgFiles(firstOnly = false): Promise<ExportFile[]> {
    const p = prefs.value
    const finish = (svg: string) => new Blob([p.svgMinify ? minifySVG(svg) : svg], { type: 'image/svg+xml' })

    if (scope.value === 'selection') {
      const object = activeObject()
      if (!object) throw new Error('Select something on the page first')
      return [{ name: buildFileName({ base: `${baseName.value}-selection`, ext: 'svg' }), blob: finish(renderSelectionSVG(object)) }]
    }

    const list = await pageTemplates(firstOnly)
    const files: ExportFile[] = []
    for (const { index, template } of list) {
      const svg = await renderPageSVG(template, {
        area: pageArea(template, p.bleed),
        background: p.svgBackground ? 'page' : 'transparent',
        fieldContext: fieldContextFor(index),
      })
      files.push({ name: buildFileName({ base: baseName.value, page: list.length > 1 ? pageLabel(index, pageCount.value) : undefined, ext: 'svg' }), blob: finish(svg) })
      step(files.length, list.length)
    }
    return files
  }

  async function pdfFiles(): Promise<ExportFile[]> {
    const p = prefs.value
    const list = await pageTemplates()
    const { exportToPDFBlob } = await import('@/utils/pdfExport')
    const blob = await exportToPDFBlob(list.map((page) => page.template), {
      fileName: baseName.value,
      kind: p.pdfKind,
      rasterizeDPI: p.pdfDpi,
      compression: p.pdfCompression,
      jpegQuality: p.pdfQuality,
      grayscale: p.pdfColor === 'grayscale',
      background: p.pdfBackground,
      bleed: p.pdfBleed,
      cropMarks: p.pdfCropMarks,
      metadata: { title: prefs.value.fileName || projectName(), author: p.author },
      password: password.value || undefined,
      fieldContext: {
        title: getFieldContext()?.title ?? '',
        pageNumbers: list.map((page) => page.index + 1),
        pageCount: pageCount.value,
      },
      onProgress: (pct) => { progress.value = pct },
    })
    return [{ name: buildFileName({ base: baseName.value, ext: 'pdf' }), blob }]
  }

  async function pptxFiles(): Promise<ExportFile[]> {
    const list = await pageTemplates()
    const { exportToPPTXBlob } = await import('@/utils/pptExport')
    const report = { slides: 0, native: 0, pictures: 0, skipped: 0 }
    const blob = await exportToPPTXBlob(list.map((page) => page.template), {
      fileName: prefs.value.fileName || projectName(),
      author: prefs.value.author || undefined,
      rasterizeUncommonFonts: rasterizeFonts.value,
      fieldContext: {
        title: getFieldContext()?.title ?? '',
        pageNumbers: list.map((page) => page.index + 1),
        pageCount: pageCount.value,
      },
      onProgress: (pct) => { progress.value = pct },
    }, report)
    if (report.skipped) {
      toast({
        title: `${report.skipped} ${report.skipped === 1 ? 'element was' : 'elements were'} left out`,
        description: 'They couldn’t be read back from the canvas, usually an image from a site that doesn’t allow exporting it.',
      })
    }
    return [{ name: buildFileName({ base: baseName.value, ext: 'pptx' }), blob }]
  }

  /** One importable file per page (the importer reads single pages) */
  async function jsonFiles(firstOnly = false): Promise<ExportFile[]> {
    const indent = prefs.value.jsonPretty ? 2 : undefined
    const toBlob = (data: unknown) => new Blob([JSON.stringify(data, null, indent)], { type: 'application/json' })

    if (scope.value === 'current' || scope.value === 'selection') {
      return [{ name: buildFileName({ base: baseName.value, ext: 'json' }), blob: toBlob({ name: projectName(), ...getJSONData() }) }]
    }

    const [canvas] = useCanvas()
    const all = serializeProjectTemplates(canvas, templates.value, templateIndex.value)
    const indices = (pages.value ?? []).slice(0, firstOnly ? 1 : undefined)
    return indices.map((index) => {
      const template = all[index]
      return {
        name: buildFileName({ base: baseName.value, page: indices.length > 1 ? pageLabel(index, pageCount.value) : undefined, ext: 'json' }),
        blob: toBlob({
          name: indices.length > 1 ? `${projectName()} ${index + 1}` : projectName(),
          ...template,
          objects: (template.objects as any[]).filter((obj) => obj?.showInExport !== false),
        }),
      }
    })
  }

  async function deliver(files: ExportFile[]) {
    const named = dedupeNames(files.map((file) => file.name)).map((name, i) => ({ ...files[i], name }))
    if (named.length === 1) {
      await saveAs(named[0].blob, named[0].name)
      return
    }
    if (prefs.value.packaging === 'zip') {
      const { default: JSZip } = await import('jszip')
      const zip = new JSZip()
      for (const file of named) zip.file(file.name, file.blob, { compression: ZIP_DEFLATE.test(file.name) ? 'DEFLATE' : 'STORE' })
      await saveAs(await zip.generateAsync({ type: 'blob' }), `${baseName.value}.zip`)
      return
    }
    for (const file of named) {
      // The desktop app asks where to save each file; cancelling one skips the rest
      if (!(await saveAs(file.blob, file.name))) return
      // Browsers block a burst of downloads
      await pause(250)
    }
  }

  const run = async () => {
    if (busy.value || blocked.value) return
    progress.value = 0
    try {
      const files = format.value === 'image' ? await imageFiles()
        : format.value === 'svg' ? await svgFiles()
        : format.value === 'pdf' ? await pdfFiles()
        : format.value === 'pptx' ? await pptxFiles()
        : await jsonFiles()
      if (!files.length) throw new Error('Nothing to export')
      await deliver(files)
    } catch (err) {
      console.error('Export failed:', err)
      toast({ title: 'Export failed', description: err instanceof Error ? err.message : String(err), variant: 'destructive' })
    } finally {
      progress.value = null
    }
  }

  // ─── Copy ──────────────────────────────────────────────────

  const canCopy = computed(() => format.value === 'image' || format.value === 'svg' || format.value === 'json')

  /** The first output to the clipboard: images as PNG (the one image type clipboards take), SVG and JSON as text */
  const copy = async () => {
    if (busy.value || blocked.value || !canCopy.value) return
    progress.value = 0
    try {
      if (format.value === 'image') {
        const p = prefs.value
        const size = validSizes.value[0]
        const render = async (): Promise<Blob> => {
          if (scope.value === 'selection') {
            const object = activeObject()
            if (!object) throw new Error('Select something on the page first')
            const area = selectionArea(object)
            const canvas = renderSelectionBitmap(object, clampScale(area, scaleFor(size.spec, area)))
            if (p.color === 'grayscale') grayscaleCanvas(canvas)
            if (p.background === 'color') flattenCanvas(canvas, p.backgroundColor)
            return encodeCanvas(canvas, 'png')
          }
          const [{ index, template }] = await pageTemplates(true)
          const area = pageArea(template, p.bleed)
          return withPageBitmap(template, {
            area,
            scale: clampScale(area, scaleFor(size.spec, area)),
            background: p.background,
            backgroundColor: p.backgroundColor,
            smoothing: p.smoothing,
            fieldContext: fieldContextFor(index),
          }, (canvas) => {
            if (p.color === 'grayscale') grayscaleCanvas(canvas)
            return encodeCanvas(canvas, 'png')
          })
        }
        // The clipboard write starts inside the click and is handed the image
        // while it renders: WebKit refuses writes made after the click's turn
        await navigator.clipboard.write([new ClipboardItem({ 'image/png': render() })])
        toast({ title: 'Copied as PNG' })
      } else {
        const [file] = format.value === 'svg' ? await svgFiles(true) : await jsonFiles(true)
        await navigator.clipboard.writeText(await file.blob.text())
        toast({ title: format.value === 'svg' ? 'Copied SVG code' : 'Copied JSON' })
      }
    } catch (err) {
      console.error('Copy failed:', err)
      toast({ title: 'Copy failed', description: err instanceof Error ? err.message : String(err), variant: 'destructive' })
    } finally {
      progress.value = null
    }
  }

  return {
    prefs, password, rasterizeFonts, setRasterizeFonts,
    format, pageCount, hasSelection, canExportSelection, scope, pages, rangeError, baseName, projectName,
    parsedSizes, sizeDimensions, addSize, removeSize, setSizeScale, setSizeSuffix,
    outputCount, multiFile, blocked, effectiveBackground,
    progress, busy, run, canCopy, copy,
  }
}

function readFlag(key: string, fallback: boolean): boolean {
  try {
    const value = localStorage.getItem(key)
    return value === null ? fallback : value !== 'false'
  } catch {
    return fallback
  }
}
