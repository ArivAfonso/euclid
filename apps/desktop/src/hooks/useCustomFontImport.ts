import { ref } from 'vue'
import { toast } from '@/components/ui/toast'
import { useMainStore } from '@/store'
import { bulkUpsertFontRecords } from '@/utils/customFontStorage'
import { createParsedFontSourcesFromFiles } from '@/utils/customFonts'

export const CUSTOM_FONT_ACCEPT = '.ttf,.otf,.woff,.woff2,.zip'

export default () => {
  const mainStore = useMainStore()
  const isImporting = ref(false)

  const importFontFiles = async (files: File[]) => {
    if (!files.length) return
    isImporting.value = true

    try {
      const parsedSources = await createParsedFontSourcesFromFiles(files)
      if (!parsedSources.length) {
        toast({
          title: 'No fonts detected',
          description: 'Please ensure the archive or folder contains supported font files.',
        })
        return
      }

      await bulkUpsertFontRecords(parsedSources.map((item) => ({
        family: item.family,
        fullName: item.fullName,
        weight: item.weight,
        style: item.style,
        format: item.format,
        data: item.buffer,
        fileName: item.fileName,
      })))

      await mainStore.refreshCustomFonts()

      toast({
        title: 'Fonts imported',
        description: `Added ${parsedSources.length} font file${parsedSources.length > 1 ? 's' : ''} to your library.`,
      })
    } catch (error) {
      console.error(error)
      toast({
        title: 'Import failed',
        description: 'We could not process one or more font files. Please try again.',
        variant: 'destructive',
      })
    } finally {
      isImporting.value = false
    }
  }

  return { isImporting, importFontFiles }
}
