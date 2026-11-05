import type { Canvas } from 'fabric'
import { propertiesToInclude } from '@/configs/canvas'
import type { Template } from '@/types/canvas'

/**
 * Every page of the project as a save writes it: the page shown in the editor
 * is read from the live canvas, the other pages from their stored data.
 * Undo history records the same data, so restoring a step gives exactly what
 * a save at that point would have kept.
 */
export const serializeProjectTemplates = (canvas: Canvas, templates: Template[], templateIndex: number): Template[] =>
  templates.map((template, index) => {
    let templateData: any

    if (index === templateIndex) {
      templateData = canvas.toObject(propertiesToInclude)
    } else {
      templateData = {
        version: template.version || '6.7.1',
        objects: template.objects || [],
        background: template.background || 'rgba(255,255,255,0)'
      }
    }

    return {
      ...template,
      version: templateData.version || template.version || '6.7.1',
      objects: templateData.objects || template.objects || [],
      background: templateData.background || template.background || 'rgba(255,255,255,0)',
      workSpace: template.workSpace,
      zoom: template.zoom,
      width: template.width,
      height: template.height,
      clip: template.clip
    }
  })
