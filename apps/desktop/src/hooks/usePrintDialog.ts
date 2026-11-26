import { ref } from 'vue'
import { isTauri } from '@/platform/env'

/** Shared so File → Print and Ctrl+P open the one print dialog */
const printDialogOpen = ref(false)

/**
 * Printing is off in the Tauri app until it's ported (Phase 3 of
 * docs/TAURI_MIGRATION_PLAN.md): File → Print is greyed out and Ctrl+P does
 * nothing. The web build still prints through the browser.
 */
export const printingAvailable = !isTauri

export default function usePrintDialog() {
  const openPrintDialog = () => {
    if (!printingAvailable) return
    printDialogOpen.value = true
  }
  return { printDialogOpen, openPrintDialog, printingAvailable }
}
