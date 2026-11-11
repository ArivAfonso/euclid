import { ref } from 'vue'

/** Shared so the topbar button, File → Print and Ctrl+P all open the one print dialog */
const printDialogOpen = ref(false)

export default function usePrintDialog() {
  const openPrintDialog = () => {
    printDialogOpen.value = true
  }
  return { printDialogOpen, openPrintDialog }
}
