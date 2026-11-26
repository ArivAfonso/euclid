import { saveAs } from '@/platform/files'
import { toast } from '@/components/ui/toast'

/**
 * Saves a file (a native Save dialog in the desktop app, a download in a
 * browser) and shows a toast if it can't be written. For callers that don't
 * handle errors themselves; the rest use `saveAs` from `@/platform/files`.
 * Resolves to `false` if the user cancelled or the save failed.
 */
export const downloadFile = (data: Blob | string, name: string): Promise<boolean> =>
  saveAs(data, name).catch((err) => {
    console.error('Save failed:', err)
    toast({ title: 'Save failed', description: err instanceof Error ? err.message : String(err), variant: 'destructive' })
    return false
  })
