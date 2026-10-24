import { describe, expect, it, vi } from 'vitest'
import { FabricObject, Point } from 'fabric'
import { defaultControls } from '@/app/fabricControls'
import { propertiesToInclude } from '@/configs/canvas'
import { Textbox } from '@/extension/object/Textbox'
import {
  WarpHost, enterWarpEditing, exitWarpEditing, getWarpGeometry, hasWarpHandles, isWarpEditing, isWarped, setWarp, withoutWarp,
} from '@/extension/warp'
import { computeWarpGeometry, normalizeWarp } from '@/utils/warp'

// Same wiring as useCanvas: every object shares this control set.
FabricObject.ownDefaults.controls = defaultControls()

const makeText = () =>
  new Textbox('Warp me', {
    width: 300,
    left: 100,
    top: 50,
    originX: 'left',
    originY: 'top',
    fontSize: 40,
    strokeWidth: 0,
  }) as unknown as WarpHost

const close = (a: { x: number; y: number }, b: { x: number; y: number }, digits = 6) => {
  expect(a.x).toBeCloseTo(b.x, digits)
  expect(a.y).toBeCloseTo(b.y, digits)
}

describe('warped elements', () => {
  it('takes the warped shape as its box and keeps its own width and height', () => {
    const text = makeText()
    const { width, height } = text
    setWarp(text, { kind: 'arch', bend: 60 })
    const geometry = computeWarpGeometry(normalizeWarp({ kind: 'arch', bend: 60 }), { width, height })
    expect(text.width).toBe(width)
    expect(text.height).toBe(height)
    const dims = text._getTransformedDimensions()
    expect(dims.x).toBeCloseTo(geometry.width, 6)
    expect(dims.y).toBeCloseTo(geometry.height, 6)
    // Measured plainly while the unwarped element is drawn
    const plain = withoutWarp(text, () => text._getTransformedDimensions())
    expect(plain.x).toBeCloseTo(width, 6)
    expect(plain.y).toBeCloseTo(height, 6)
  })

  it('keeps its centre when the warp changes from the panel', () => {
    const text = makeText()
    const center = text.getCenterPoint()
    setWarp(text, { kind: 'circle', bend: 80 })
    close(text.getCenterPoint(), center)
    setWarp(text, null)
    close(text.getCenterPoint(), center)
    expect(isWarped(text)).toBe(false)
    expect(text._getTransformedDimensions().x).toBeCloseTo(300, 6)
  })

  it('keeps the unwarped centre in place when anchored to the content', () => {
    const text = makeText()
    text.set({ angle: 30 })
    setWarp(text, { kind: 'rise', bend: 20 })
    const contentCentre = () => {
      const offset = getWarpGeometry(text as WarpHost & { warp: any }).offset
      return new Point(-offset.x, -offset.y).transform(text.calcTransformMatrix())
    }
    const before = contentCentre()
    setWarp(text, { kind: 'rise', bend: 80 }, 'content')
    close(contentCentre(), before)
  })

  it('serializes the warp and restores it', async () => {
    const text = makeText()
    setWarp(text, { kind: 'wave', bend: 30, rotateY: 25, depth: 10 })
    const json = JSON.parse(JSON.stringify(text.toObject(propertiesToInclude as any)))
    expect(json.warp).toMatchObject({ kind: 'wave', bend: 30, rotateY: 25, depth: 10 })
    const restored = (await Textbox.fromObject(json)) as unknown as WarpHost
    expect(restored.warp).toEqual(text.warp)
    expect(isWarped(restored)).toBe(true)
    // An undo back to "no warp" carries null
    restored.set({ warp: null })
    expect(isWarped(restored)).toBe(false)
  })

  it('hides the text width handles while warped', () => {
    const text = makeText()
    expect(text.isControlVisible('ml')).toBe(true)
    setWarp(text, { kind: 'flag', bend: 40 })
    expect(text.isControlVisible('ml')).toBe(false)
    expect(text.isControlVisible('mr')).toBe(false)
    expect(text.isControlVisible('tl')).toBe(true)
  })

  it('draws the plain element once, then through the mesh', () => {
    const text = makeText()
    setWarp(text, { kind: 'bulge', bend: 50, depth: 15 })
    let warpedDuringRender: boolean | undefined
    const render = vi.spyOn(text, '_render').mockImplementation(() => {
      warpedDuringRender = isWarped(text)
    })
    const ctx = document.createElement('canvas').getContext('2d') as CanvasRenderingContext2D
    text.drawObject(ctx, false, {} as any)
    expect(render).toHaveBeenCalledTimes(1)
    expect(warpedDuringRender).toBe(false)
    expect(isWarped(text)).toBe(true)
  })

  it('exports warped elements to SVG as an image in their own transform', () => {
    const text = makeText()
    setWarp(text, { kind: 'arch', bend: 40 })
    // jsdom's stand-in context cannot draw glyphs
    vi.spyOn(text, '_render').mockImplementation(() => {})
    const svg = text.toSVG()
    expect(svg).toContain('<image')
    expect(svg).toContain('transform="matrix(')
  })
})

describe('warp handles', () => {
  it('swaps in one handle per point and back', () => {
    const text = makeText()
    const controls = text.controls
    setWarp(text, { kind: 'arch', bend: 40 })
    expect(hasWarpHandles(text)).toBe(false)
    expect(enterWarpEditing(text)).toBe(false)

    setWarp(text, { kind: 'distort', corners: [0, 0.1, 1, 0, 1, 1, 0, 0.9] })
    expect(enterWarpEditing(text)).toBe(true)
    expect(isWarpEditing(text)).toBe(true)
    expect(Object.keys(text.controls)).toEqual(['warpFrame', 'warp0', 'warp1', 'warp2', 'warp3'])
    exitWarpEditing(text)
    expect(text.controls).toBe(controls)

    setWarp(text, { kind: 'custom', points: normalizeWarp({}).points ?? undefined, horizontal: 30 })
    enterWarpEditing(text)
    expect(Object.keys(text.controls)).toHaveLength(17)
  })

  it('edits a flat Custom shape (fresh or reset) from its first drag', () => {
    const text = makeText()
    setWarp(text, { kind: 'custom' })
    expect(isWarped(text)).toBe(false)
    expect(enterWarpEditing(text)).toBe(true)
    const control = text.controls.warp1
    const handle = () => control.positionHandler(new Point(), [1, 0, 0, 1, 0, 0], text as any, control)
    const target = handle().add(new Point(0, -40))
    control.actionHandler!(new MouseEvent('mousemove'), { target: text, original: {} } as any, target.x, target.y)
    expect(isWarped(text)).toBe(true)
    close(handle(), target, 4)
  })

  it('moves a corner under the pointer and remembers the warp for undo', () => {
    const text = makeText()
    text.set({ angle: 15 })
    setWarp(text, { kind: 'distort', corners: [0, 0.1, 1, 0, 1, 1, 0, 0.9], rotateY: 20 })
    enterWarpEditing(text)
    const control = text.controls.warp0
    const handle = () => control.positionHandler(new Point(), [1, 0, 0, 1, 0, 0], text as any, control)
    const target = handle().add(new Point(-25, -12))
    const transform: any = { target: text, original: { left: text.left, top: text.top } }
    const before = text.warp
    expect(control.actionHandler!(new MouseEvent('mousemove'), transform, target.x, target.y)).toBe(true)
    expect(transform.original.warp).toEqual(before)
    expect(text.warp?.corners?.[0]).not.toBeCloseTo(0, 3)
    close(handle(), target, 2)
  })
})
