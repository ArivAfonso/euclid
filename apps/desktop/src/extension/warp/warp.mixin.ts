/**
 * Warp support for fabric classes (text and images).
 *
 * A warped element keeps its own width / height (text keeps wrapping, the
 * image keeps its crop) and renders in two passes:
 *  1. the plain element into an off-screen canvas, at the resolution of the
 *     context it is being drawn on (zoom, retina, export multiplier), so the
 *     result stays crisp;
 *  2. that bitmap through the warp mesh onto the context.
 *
 * Its bounding box (selection, controls, cache, hit testing, groups, export)
 * becomes the warped shape's, centred on the element.
 */
import { Point, util, type FabricObject, type TSVGReviver } from 'fabric'
import {
  WarpGeometry, WarpMesh, WarpSettings, buildWarpMesh, computeWarpGeometry, isWarpActive, normalizeWarp,
} from '@/utils/warp'
import { fitWarpScale, renderWarpMesh, scratchCanvas, tintCanvas } from './renderer'

export type WarpAnchor = 'center' | 'content'

export interface WarpHost extends FabricObject {
  warp?: WarpSettings | null
  isEditing?: boolean
  __isCropping?: boolean
  fontSize?: number
  text?: string
  /** Set while the plain element is drawn / measured. */
  __warpBypass?: boolean
  __warpGeometry?: { warp: WarpSettings; width: number; height: number; geometry: WarpGeometry }
  __warpMesh?: { warp: WarpSettings; width: number; height: number; margin: number; cells: number; mesh: WarpMesh }
  _effectsCachePadding?: () => number
}

const INSTALLED = Symbol('warp-installed')
const TEXT_SIDE_CONTROLS = new Set(['ml', 'mr', 'mt', 'mb'])

const isTextHost = (obj: WarpHost) => typeof obj.text === 'string' && typeof obj.fontSize === 'number'

// Dimensions are read many times per frame; warps are immutable once set
const activeWarps = new WeakMap<WarpSettings, boolean>()
const warpIsActive = (warp?: WarpSettings | null) => {
  if (!warp) return false
  let active = activeWarps.get(warp)
  if (active === undefined) {
    active = isWarpActive(warp)
    activeWarps.set(warp, active)
  }
  return active
}

/** The element renders (and measures) warped right now. */
export const isWarped = (obj: WarpHost): obj is WarpHost & { warp: WarpSettings } =>
  !obj.__warpBypass && !obj.__isCropping && warpIsActive(obj.warp) && obj.width > 0 && obj.height > 0

export const getWarpGeometry = (obj: WarpHost & { warp: WarpSettings }): WarpGeometry => {
  const cached = obj.__warpGeometry
  if (cached && cached.warp === obj.warp && cached.width === obj.width && cached.height === obj.height) {
    return cached.geometry
  }
  const geometry = computeWarpGeometry(obj.warp, { width: obj.width, height: obj.height })
  obj.__warpGeometry = { warp: obj.warp, width: obj.width, height: obj.height, geometry }
  return geometry
}

/** Raw warp coordinates − offset = the element's local coordinates. */
export const getWarpOffset = (obj: WarpHost) => (isWarped(obj) ? getWarpGeometry(obj).offset : { x: 0, y: 0 })

const getWarpMesh = (obj: WarpHost & { warp: WarpSettings }, margin: number, cells: number) => {
  const cached = obj.__warpMesh
  if (
    cached && cached.warp === obj.warp && cached.width === obj.width && cached.height === obj.height &&
    cached.margin === margin && cached.cells === cells
  ) {
    return cached.mesh
  }
  const mesh = buildWarpMesh(obj.warp, { width: obj.width, height: obj.height }, margin / obj.width, margin / obj.height, cells)
  obj.__warpMesh = { warp: obj.warp, width: obj.width, height: obj.height, margin, cells, mesh }
  return mesh
}

/** Room around the box that the plain render may paint into (strokes, glyph overhang, text effects). */
const warpMargin = (obj: WarpHost) => {
  let margin = Math.max(2, obj.strokeWidth || 0)
  if (isTextHost(obj)) margin += (obj.fontSize || 0) * 0.3
  try {
    margin += obj._effectsCachePadding?.() || 0
  } catch {
    // effect padding is best effort
  }
  return Math.ceil(margin)
}

const contextScale = (ctx: CanvasRenderingContext2D) => {
  const m = typeof ctx.getTransform === 'function' ? ctx.getTransform() : null
  const sx = m ? Math.hypot(m.a, m.b) : 1
  const sy = m ? Math.hypot(m.c, m.d) : 1
  return { x: sx > 0 && Number.isFinite(sx) ? sx : 1, y: sy > 0 && Number.isFinite(sy) ? sy : 1 }
}

type DrawObject = (this: WarpHost, ctx: CanvasRenderingContext2D, forClipping: boolean | undefined, context: any) => void

/** Run `fn` with the element measuring and drawing as if it were not warped. */
export const withoutWarp = <T>(obj: WarpHost, fn: () => T): T => {
  const previous = obj.__warpBypass
  obj.__warpBypass = true
  try {
    return fn()
  } finally {
    obj.__warpBypass = previous
  }
}

const drawWarped = (obj: WarpHost & { warp: WarpSettings }, ctx: CanvasRenderingContext2D, drawPlain: DrawObject) => {
  const W = obj.width, H = obj.height
  const geometry = getWarpGeometry(obj)
  const margin = warpMargin(obj)
  const mesh = getWarpMesh(obj, margin, 6000)
  const wanted = contextScale(ctx)
  const fit = Math.min(
    fitWarpScale(mesh.bounds, wanted.x, wanted.y),
    fitWarpScale({ x0: 0, y0: 0, x1: W + 2 * margin, y1: H + 2 * margin }, wanted.x, wanted.y),
  )
  const scaleX = wanted.x * fit, scaleY = wanted.y * fit

  // 1. The plain element, centred in a canvas spanning the box plus margins
  const source = scratchCanvas('warp-source', (W + 2 * margin) * scaleX, (H + 2 * margin) * scaleY)
  const sctx = source.getContext('2d')
  if (!sctx) return
  const zoomX = source.width / (W + 2 * margin), zoomY = source.height / (H + 2 * margin)
  const cx = source.width / 2, cy = source.height / 2
  sctx.setTransform(zoomX, 0, 0, zoomY, cx, cy)
  withoutWarp(obj, () => drawPlain.call(obj, sctx, false, {
    zoomX, zoomY, cacheTranslationX: cx, cacheTranslationY: cy,
    width: source.width, height: source.height, parentClipPaths: [],
  }))

  // 2. Through the mesh
  const bounds = mesh.bounds
  const target = {
    originX: bounds.x0 - 1 / scaleX,
    originY: bounds.y0 - 1 / scaleY,
    scaleX,
    scaleY,
    width: Math.max(1, Math.ceil((bounds.x1 - bounds.x0) * scaleX) + 2),
    height: Math.max(1, Math.ceil((bounds.y1 - bounds.y0) * scaleY) + 2),
  }
  const warped = renderWarpMesh(source, mesh, target)
  const left = target.originX - geometry.offset.x
  const top = target.originY - geometry.offset.y

  // 3. Extrusion behind it, composited first so opacity / shadow apply once
  const { x: ex, y: ey } = geometry.extrude
  if (ex || ey) {
    const pex = ex * scaleX, pey = ey * scaleY
    const steps = Math.min(256, Math.max(1, Math.ceil(Math.hypot(pex, pey))))
    const shiftX = Math.min(0, pex), shiftY = Math.min(0, pey)
    const tint = tintCanvas(warped, obj.warp.depthColor)
    const composite = scratchCanvas('warp-composite', warped.width + Math.abs(pex) + 1, warped.height + Math.abs(pey) + 1)
    const cctx = composite.getContext('2d')
    if (!cctx) return
    for (let i = steps; i >= 1; i--) {
      cctx.drawImage(tint, -shiftX + (pex * i) / steps, -shiftY + (pey * i) / steps)
    }
    cctx.drawImage(warped, -shiftX, -shiftY)
    ctx.drawImage(composite, left + shiftX / scaleX, top + shiftY / scaleY, composite.width / scaleX, composite.height / scaleY)
    return
  }
  ctx.drawImage(warped, left, top, target.width / scaleX, target.height / scaleY)
}

/** Raster SVG for a warped element: an <image> in the element's own transform. */
const warpedSVG = (obj: WarpHost, reviver?: TSVGReviver) => {
  const element = obj.toCanvasElement({ withoutTransform: true, withoutShadow: true, multiplier: 2 } as any)
  const size = obj._getNonTransformedDimensions()
  const markup = [
    `<g transform="${util.matrixToSVG(obj.calcOwnMatrix())}"${obj.opacity !== 1 ? ` opacity="${obj.opacity}"` : ''}>\n`,
    `<image xlink:href="${element.toDataURL('image/png')}" href="${element.toDataURL('image/png')}" `,
    `x="${util.toFixed(-size.x / 2, 2)}" y="${util.toFixed(-size.y / 2, 2)}" `,
    `width="${util.toFixed(size.x, 2)}" height="${util.toFixed(size.y, 2)}" preserveAspectRatio="none"></image>\n`,
    '</g>\n',
  ].join('')
  return reviver ? reviver(markup) : markup
}

/**
 * Keep the element in place while its warp changes:
 * - 'center': the bounding box keeps its centre (panel edits)
 * - 'content': the unwarped centre stays put, so dragging one handle does
 *   not shift the rest of the shape (on-canvas edits)
 */
export const setWarp = (obj: WarpHost, next: Partial<WarpSettings> | null | undefined, anchor: WarpAnchor = 'center') => {
  const center = obj.getRelativeCenterPoint()
  const before = getWarpOffset(obj)
  obj.set('warp', next ? normalizeWarp(next) : null)
  if (anchor === 'content') {
    const after = getWarpOffset(obj)
    const m = obj.calcOwnMatrix()
    const shift = util.transformPoint(new Point(after.x - before.x, after.y - before.y), m, true)
    obj.setPositionByOrigin(center.add(shift), 'center', 'center')
  } else {
    obj.setPositionByOrigin(center, 'center', 'center')
  }
  obj.setCoords()
  obj.dirty = true
  ;(obj.group as any)?.set?.('dirty', true)
  obj.canvas?.fire('warp:changed' as any, { target: obj })
}

/**
 * Patch a fabric class so its instances honour `warp`. Safe to call on a
 * class and on its subclasses: wrappers step aside while the plain element
 * is being drawn or measured.
 */
export const installWarp = (klass: { prototype: any }) => {
  const proto = klass.prototype
  if (Object.prototype.hasOwnProperty.call(proto, INSTALLED)) return
  Object.defineProperty(proto, INSTALLED, { value: true })

  const baseDrawObject: DrawObject = proto.drawObject
  proto.drawObject = function (this: WarpHost, ctx: CanvasRenderingContext2D, forClipping: boolean | undefined, context: any) {
    if (forClipping || !isWarped(this)) return baseDrawObject.call(this, ctx, forClipping, context)
    // Text being typed into shows plain, centred in the warped box
    if (this.isEditing) return withoutWarp(this, () => baseDrawObject.call(this, ctx, forClipping, context))
    drawWarped(this, ctx, baseDrawObject)
  }

  const baseTransformed = proto._getTransformedDimensions
  proto._getTransformedDimensions = function (this: WarpHost, options: any = {}) {
    if (options.width === undefined && options.height === undefined && isWarped(this)) {
      const geometry = getWarpGeometry(this)
      return baseTransformed.call(this, { ...options, width: geometry.width, height: geometry.height })
    }
    return baseTransformed.call(this, options)
  }

  const baseNonTransformed = proto._getNonTransformedDimensions
  proto._getNonTransformedDimensions = function (this: WarpHost) {
    if (isWarped(this)) {
      const geometry = getWarpGeometry(this)
      return new Point(geometry.width, geometry.height).scalarAdd(this.strokeWidth)
    }
    return baseNonTransformed.call(this)
  }

  const baseCacheDimensions = proto._getCacheCanvasDimensions
  proto._getCacheCanvasDimensions = function (this: WarpHost) {
    const dims = baseCacheDimensions.call(this)
    if (this.isEditing && isWarped(this)) {
      // The plain text shown while typing can be larger than the warped box
      const plain = withoutWarp(this, () => baseCacheDimensions.call(this))
      dims.width = Math.max(dims.width, plain.width)
      dims.height = Math.max(dims.height, plain.height)
      dims.x = Math.max(dims.x, plain.x)
      dims.y = Math.max(dims.y, plain.y)
    }
    return dims
  }

  const baseSet = proto._set
  proto._set = function (this: WarpHost, key: string, value: any) {
    if (key !== 'warp') return baseSet.call(this, key, value)
    const result = baseSet.call(this, key, value ? normalizeWarp(value) : null)
    this.dirty = true
    return result
  }

  const baseControlVisible = proto.isControlVisible
  proto.isControlVisible = function (this: WarpHost, key: string) {
    // Text side handles change the wrapping width, which the warped box does not show
    if (TEXT_SIDE_CONTROLS.has(key) && isTextHost(this) && isWarped(this)) return false
    return baseControlVisible.call(this, key)
  }

  const baseToSVG = proto.toSVG
  proto.toSVG = function (this: WarpHost, reviver?: TSVGReviver) {
    if (!isWarped(this)) return baseToSVG.call(this, reviver)
    return warpedSVG(this, reviver)
  }

  proto.setWarp = function (this: WarpHost, next: Partial<WarpSettings> | null | undefined, anchor?: WarpAnchor) {
    setWarp(this, next, anchor)
  }
}
