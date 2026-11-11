import { StaticCanvas, type FabricObject } from 'fabric'
import type { FieldContext } from '@/extension/text/textFields'
import { refreshFields } from '@/extension/text/richTextCommands'
import { richTextboxesIn } from '@/extension/text/textInteractions'
import { WorkSpaceDrawType, WorkSpaceThumbType } from '@/configs/canvas'
import { ElementNames } from '@/types/elements'
import type { Template } from '@/types/canvas'
import { normalizeProjectTemplate } from '@/utils/projectImport'
import { enlivenObject, getTemplateBounds, OBJECT_LOAD_TIMEOUT_MS } from '@/utils/templateThumbnail'

export interface RenderPrintPageOptions {
  /** Output pixels per design pixel */
  scale: number
  /** Paint the artboard's fill. Off prints the design on plain white to save ink */
  background: boolean
  /** Page number, page count… for text fields on this page */
  fieldContext?: FieldContext
}

/** Printing leaves out what export leaves out: editor overlays, guides, and elements hidden from export */
const isPrintable = (obj: any, background: boolean) =>
  !!obj &&
  !WorkSpaceThumbType.includes(obj.id) &&
  (background || obj.id !== WorkSpaceDrawType) &&
  obj.showInExport !== false &&
  String(obj.type).toLowerCase() !== ElementNames.REFERENCELINE

/**
 * Renders one page's artboard to a PNG straight from its serialized template,
 * the same way project thumbnails are drawn, so any page prints without being
 * loaded into the editor. Fonts must already be loaded.
 */
export async function renderPrintPage(source: Partial<Template>, options: RenderPrintPageOptions): Promise<Blob> {
  const bounds = getTemplateBounds(source)
  if (!(bounds.width > 0 && bounds.height > 0)) throw new Error('This page has no artboard to print')

  const template = normalizeProjectTemplate(source)
  const { scale, background } = options
  const serialized = (template.objects as any[]).filter((obj) => isPrintable(obj, background))
  // An object that fails to load (broken image URL, CORS) is skipped rather than failing the page
  const hydrated = await Promise.all(serialized.map((obj) => enlivenObject(obj, OBJECT_LOAD_TIMEOUT_MS)))
  // Fields show this page's number and today's date, not what was last saved
  if (options.fieldContext) {
    for (const textbox of richTextboxesIn(hydrated.filter((obj): obj is FabricObject => !!obj))) {
      refreshFields(textbox, options.fieldContext)
    }
  }

  const canvas = new StaticCanvas(undefined, {
    width: Math.max(1, Math.round(bounds.width * scale)),
    height: Math.max(1, Math.round(bounds.height * scale)),
    renderOnAddRemove: false,
    enableRetinaScaling: false,
    skipOffscreen: true,
  })

  try {
    const fill = template.workSpace?.fill
    canvas.backgroundColor = background && typeof fill === 'string' && fill ? fill : '#ffffff'
    canvas.setViewportTransform([scale, 0, 0, scale, -bounds.left * scale, -bounds.top * scale])
    hydrated.forEach((obj) => obj && canvas.add(obj))
    canvas.renderAll()

    return await new Promise<Blob>((resolve, reject) => {
      canvas.getElement().toBlob(
        (blob) => (blob ? resolve(blob) : reject(new Error('The page could not be rendered for printing'))),
        'image/png',
      )
    })
  } finally {
    // dispose() returns a promise; a failed cleanup must not surface as an unhandled rejection
    void canvas.dispose().catch(() => undefined)
  }
}
