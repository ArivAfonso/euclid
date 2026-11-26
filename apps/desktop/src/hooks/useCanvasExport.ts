import { storeToRefs } from 'pinia'
import { useTemplatesStore } from '@/store'
import { propertiesToInclude } from '@/configs/canvas'
import useCanvas from '@/views/Canvas/useCanvas'

/**
 * The open page as importable JSON. Every other export (images, SVG, PDF,
 * PowerPoint) draws pages straight from their saved data; see
 * components/FileExport/useDownload.
 */
export default () => {
  const { currentTemplate } = storeToRefs(useTemplatesStore())

  const getJSONData = () => {
    const [ canvas ] = useCanvas()
    // Elements marked "don't show in export" are left out
    const hidden = canvas.getObjects().filter((obj: any) => obj.showInExport === false)
    const visibility = hidden.map((obj) => obj.visible)
    hidden.forEach((obj) => obj.set({ visible: false }))
    const serializer = canvas.toObject(propertiesToInclude)
    serializer.workSpace = currentTemplate.value.workSpace
    serializer.zoom = currentTemplate.value.zoom
    serializer.width = currentTemplate.value.width
    serializer.height = currentTemplate.value.height
    hidden.forEach((obj, i) => obj.set({ visible: visibility[i] }))
    canvas.renderAll()
    return serializer
  }

  return {
    getJSONData,
  }
}
