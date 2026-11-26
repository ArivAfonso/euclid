import { buildPrintHtml, type PrintDocumentOptions } from './printDocument'
import type { SheetLayout } from './printLayout'

export interface PrintResult {
  success: boolean
  canceled?: boolean
  error?: string
}

export interface RenderedSheet {
  layout: SheetLayout
  image: Blob
}

/** Browsers' print() returns long before printing ends in some engines; give up on cleanup after this */
const BROWSER_CLEANUP_TIMEOUT_MS = 10 * 60 * 1000

/**
 * Prints rendered sheets through the browser's print dialog, where the
 * printer, copies and two-sided settings are chosen. (The desktop app has no
 * printing yet: see docs/TAURI_MIGRATION_PLAN.md, Phase 3.)
 */
export async function printSheets(sheets: RenderedSheet[], documentOptions: PrintDocumentOptions): Promise<PrintResult> {
  if (!sheets.length) return { success: false, error: 'Nothing to print' }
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
