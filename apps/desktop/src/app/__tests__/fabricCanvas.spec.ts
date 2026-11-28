import { beforeEach, describe, expect, it } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import type { TMat2D } from 'fabric'
import { FabricCanvas } from '@/app/fabricCanvas'

const VIEWPORT: TMat2D = [0.5, 0, 0, 0.5, 40, 30]

const makeCanvas = () => {
  const canvas = new FabricCanvas(document.createElement('canvas'), { width: 800, height: 600 })
  canvas.setViewportTransform([...VIEWPORT])
  return canvas
}

// toCanvasElement is what toDataURL uses for project thumbnails and exports
describe('FabricCanvas.toCanvasElement', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
  })

  it('lets render overlays use the top context, and leaves the canvas as it was', () => {
    const canvas = makeCanvas()
    const topContext = canvas.getTopContext()
    const seen: CanvasRenderingContext2D[] = []
    // Like the distance guide and hover borders, which clear and draw on it every render
    canvas.on('before:render', () => {
      seen.push(canvas.getTopContext())
      canvas.clearContext(canvas.getTopContext())
    })

    const element = canvas.toCanvasElement(1, { width: 400, height: 400 })

    expect([element.width, element.height]).toEqual([400, 400])
    expect(seen).toHaveLength(1)
    // Overlays drew somewhere other than the visible canvas
    expect(seen[0]).toBeDefined()
    expect(seen[0]).not.toBe(topContext)
    expect(canvas.getTopContext()).toBe(topContext)
    expect([canvas.width, canvas.height]).toEqual([800, 600])
    expect(canvas.viewportTransform).toEqual(VIEWPORT)
  })

  it('puts the canvas back when the render fails', () => {
    const canvas = makeCanvas()
    const topContext = canvas.getTopContext()
    canvas.on('after:render', () => {
      throw new Error('render failed')
    })

    expect(() => canvas.toCanvasElement(1, { width: 400, height: 400 })).toThrow('render failed')

    expect(canvas.getTopContext()).toBe(topContext)
    expect([canvas.width, canvas.height]).toEqual([800, 600])
    expect(canvas.viewportTransform).toEqual(VIEWPORT)
    expect(canvas.enableRetinaScaling).toBe(true)
  })
})
