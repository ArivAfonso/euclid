import type { PrintDuplexMode, PrintResult, PrintSettings } from '@/types/electron'
import { buildPrintHtml, type PrintDocumentOptions } from './printDocument'
import type { SheetLayout } from './printLayout'

export type { PrintDuplexMode, PrintResult, PrintSettings }

export interface RenderedSheet {
  layout: SheetLayout
  image: Blob
}

/** In the desktop app, printing goes through Electron and these settings reach the printer */
export const canPrintNatively = () => typeof window !== 'undefined' && !!window.electron?.print

/** Browsers' print() returns long before printing ends in some engines; give up on cleanup after this */
const BROWSER_CLEANUP_TIMEOUT_MS = 10 * 60 * 1000

/**
 * Prints rendered sheets. The desktop app hands the document to Electron, which
 * prints it with `settings` (straight to the chosen printer, or through the
 * system dialog). Browsers only offer their own print dialog, so there the
 * printer, copies and duplex settings are chosen in that dialog instead.
 */
export async function printSheets(
  sheets: RenderedSheet[],
  documentOptions: PrintDocumentOptions,
  settings: PrintSettings,
): Promise<PrintResult> {
  if (!sheets.length) return { success: false, error: 'Nothing to print' }

  if (window.electron?.print) {
    // Images travel as binary and are written next to the HTML, which names them
    const html = buildPrintHtml(sheets.map((sheet, i) => ({ layout: sheet.layout, src: `page-${i + 1}.png` })), documentOptions)
    const images = await Promise.all(sheets.map((sheet) => sheet.image.arrayBuffer()))
    return window.electron.print.printDocument({ html, images, settings })
  }

  return printInBrowser(sheets, documentOptions)
}

function printInBrowser(sheets: RenderedSheet[], documentOptions: PrintDocumentOptions): Promise<PrintResult> {
  return new Promise((resolve) => {
    const urls = sheets.map((sheet) => URL.createObjectURL(sheet.image))
    const iframe = document.createElement('iframe')
    iframe.setAttribute('aria-hidden', 'true')
    iframe.tabIndex = -1
    Object.assign(iframe.style, {
      position: 'fixed', right: '0', bottom: '0', width: '0', height: '0', border: '0', opacity: '0', pointerEvents: 'none',
    })

    let cleaned = false
    const cleanup = () => {
      if (cleaned) return
      cleaned = true
      iframe.remove()
      urls.forEach((url) => URL.revokeObjectURL(url))
    }

    iframe.onload = async () => {
      const frame = iframe.contentWindow
      if (!frame) {
        cleanup()
        resolve({ success: false, error: 'Could not prepare the pages for printing' })
        return
      }
      try {
        // Every page must be decoded before the dialog snapshots the document
        await Promise.all(Array.from(frame.document.images, (img) => img.decode().catch(() => undefined)))
        frame.addEventListener('afterprint', () => setTimeout(cleanup), { once: true })
        setTimeout(cleanup, BROWSER_CLEANUP_TIMEOUT_MS)
        frame.focus()
        frame.print()
        // Browsers don't report whether the dialog printed or was cancelled
        resolve({ success: true })
      } catch (error) {
        cleanup()
        resolve({ success: false, error: String(error) })
      }
    }

    // srcdoc shares this page's origin, so it can load the blob: URLs
    iframe.srcdoc = buildPrintHtml(sheets.map((sheet, i) => ({ layout: sheet.layout, src: urls[i] })), documentOptions)
    document.body.appendChild(iframe)
  })
}
