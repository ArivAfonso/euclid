import { Shadow, util, type FabricObject } from 'fabric'
import type { EffectItem } from '@/types/common'

/**
 * Stacked paints, Figma-style: besides its own fill, stroke and shadow, an
 * object can carry extra layers in its `effects` list, added with the + of
 * the Fill / Stroke / Effects sections:
 *   type 0  stroke layer: a wider outline under the object (optionally offset)
 *   type 1  shadow layer: an extra drop shadow
 *   type 2  fill layer:   a color painted over the object's own fill
 * Text and images draw these in their own classes; shapes get them from
 * `withPaintLayers` below.
 */
export const EFFECT_STROKE = 0
export const EFFECT_SHADOW = 1
export const EFFECT_FILL = 2

export type PaintLayerKind = 'stroke' | 'shadow' | 'fill'

type LayerHost = FabricObject & {
  effects?: EffectItem[]
  fillRule?: CanvasFillRule
  /** Set while a layer pass re-renders the outline, see `renderPass` */
  __paintLayerPass?: (ctx: CanvasRenderingContext2D) => void
  _render(ctx: CanvasRenderingContext2D): void
  _renderFill(ctx: CanvasRenderingContext2D): void
  _renderStroke(ctx: CanvasRenderingContext2D): void
}

/** Which layer kinds an object can stack (empty when it can't stack any). */
export const paintLayerKinds = (object: unknown): PaintLayerKind[] =>
  ((object as { paintLayerKinds?: PaintLayerKind[] } | null | undefined)?.paintLayerKinds) ?? []

export const supportsPaintLayer = (object: unknown, kind: PaintLayerKind) => paintLayerKinds(object).includes(kind)

/** How far the visible layers reach past the outline, in object units (for the render cache). */
export const effectsPadding = (effects?: EffectItem[]) => {
  if (!effects?.length) return 0
  let pad = 0
  for (const item of effects) {
    if (item.visible === false) continue
    if (item.type === EFFECT_SHADOW) {
      pad = Math.max(pad, (item.blur || 0) + Math.max(Math.abs(item.offsetX || 0), Math.abs(item.offsetY || 0)))
    } else if (item.type === EFFECT_STROKE) {
      const offset = item.isSkew ? Math.max(Math.abs(item.offsetX || 0), Math.abs(item.offsetY || 0)) : 0
      pad = Math.max(pad, (item.strokeWidth || 0) / 2 + offset)
    }
  }
  return pad
}

/** Far enough that a pass drawn there never lands on the cache, only its shadow does. */
const OFFSCREEN = 100000

/**
 * Re-runs the object's own `_render` (so its outline is rebuilt, moved by
 * dx / dy) with `paint` drawing instead of the regular fill and stroke.
 */
const renderPass = (object: LayerHost, ctx: CanvasRenderingContext2D, dx: number, dy: number, paint: (ctx: CanvasRenderingContext2D) => void) => {
  ctx.save()
  ctx.translate(dx, dy)
  object.__paintLayerPass = paint
  try {
    object._render(ctx)
  } finally {
    object.__paintLayerPass = undefined
    ctx.restore()
  }
}

/** How much the context's transform scales each axis (object resize, zoom, retina, export size) */
const transformScale = (ctx: CanvasRenderingContext2D) => {
  const m = ctx.getTransform()
  return { x: Math.hypot(m.a, m.b) || 1, y: Math.hypot(m.c, m.d) || 1 }
}

/**
 * Sets a shadow layer on `ctx` in object units. Canvas shadows ignore the
 * transform, so they're scaled by hand, the way fabric scales an object's own
 * shadow; otherwise they'd keep their size on screen while the object is
 * resized or the canvas zoomed.
 */
export const setLayerShadow = (ctx: CanvasRenderingContext2D, item: EffectItem, fallbackColor: string) => {
  const scale = transformScale(ctx)
  ctx.shadowColor = item.shadowColor || fallbackColor
  ctx.shadowBlur = (item.blur || 0) * (scale.x + scale.y) / 2
  ctx.shadowOffsetX = (item.offsetX || 0) * scale.x
  ctx.shadowOffsetY = (item.offsetY || 0) * scale.y
}

const drawShadowLayer = (object: LayerHost, ctx: CanvasRenderingContext2D, item: EffectItem) => {
  // Draw the shape itself far off so only its shadow shows (a fill with
  // transparency would otherwise be painted twice)
  const m = ctx.getTransform()
  renderPass(object, ctx, -OFFSCREEN, 0, (c) => {
    c.save()
    setLayerShadow(c, item, 'rgba(0, 0, 0, 0.25)')
    c.shadowOffsetX += OFFSCREEN * m.a
    c.shadowOffsetY += OFFSCREEN * m.b
    object._renderFill(c)
    object._renderStroke(c)
    c.restore()
  })
}

const strokeCurrentPath = (object: LayerHost, ctx: CanvasRenderingContext2D, item: EffectItem) => {
  ctx.save()
  ctx.strokeStyle = item.stroke
  ctx.lineWidth = item.strokeWidth
  ctx.lineJoin = item.strokeLineJoin || 'round'
  ctx.lineCap = (object.strokeLineCap as CanvasLineCap) || 'butt'
  ctx.miterLimit = object.strokeMiterLimit || 4
  ctx.setLineDash([])
  ctx.stroke()
  ctx.restore()
}

/** The layers under the object: shadows and stroke layers, bottom one first. */
const renderLayersBelow = (object: LayerHost, ctx: CanvasRenderingContext2D) => {
  const effects = object.effects
  if (!effects?.length) return
  for (let i = effects.length - 1; i >= 0; i--) {
    const item = effects[i]
    if (item.visible === false) continue
    if (item.type === EFFECT_SHADOW) {
      drawShadowLayer(object, ctx, item)
    } else if (item.type === EFFECT_STROKE && item.strokeWidth > 0 && item.stroke) {
      if (item.isSkew && (item.offsetX || item.offsetY)) {
        renderPass(object, ctx, item.offsetX || 0, item.offsetY || 0, (c) => strokeCurrentPath(object, c, item))
      } else {
        strokeCurrentPath(object, ctx, item)
      }
    }
  }
}

/** Fill layers, over the object's own fill (and under its stroke). */
const renderFillLayers = (object: LayerHost, ctx: CanvasRenderingContext2D) => {
  const effects = object.effects
  if (!effects?.length) return
  for (const item of effects) {
    if (item.visible === false || item.type !== EFFECT_FILL || !item.fill) continue
    ctx.save()
    ctx.fillStyle = item.fill
    ctx.fill(object.fillRule || 'nonzero')
    ctx.restore()
  }
}

/**
 * Gives a shape class stacked stroke, shadow and fill layers: they render
 * around the regular paint, and the render cache grows to fit them.
 */
export const withPaintLayers = (klass: { prototype: object }) => {
  const proto = klass.prototype as LayerHost & Record<string, any>
  const baseCacheDimensions = proto._getCacheCanvasDimensions

  proto.paintLayerKinds = ['fill', 'stroke', 'shadow'] satisfies PaintLayerKind[]

  proto._renderPaintInOrder = function (this: LayerHost, ctx: CanvasRenderingContext2D) {
    if (this.__paintLayerPass) {
      this.__paintLayerPass(ctx)
      return
    }
    renderLayersBelow(this, ctx)
    const fills = () => {
      this._renderFill(ctx)
      renderFillLayers(this, ctx)
    }
    if (this.paintFirst === 'stroke') {
      this._renderStroke(ctx)
      fills()
    } else {
      fills()
      this._renderStroke(ctx)
    }
  }

  proto._getCacheCanvasDimensions = function (this: LayerHost) {
    const dims = baseCacheDimensions.call(this)
    const pad = effectsPadding(this.effects)
    if (pad > 0) {
      dims.width = Math.ceil(dims.width + pad * 2 * dims.zoomX)
      dims.height = Math.ceil(dims.height + pad * 2 * dims.zoomY)
    }
    return dims
  }
}

// ─── Hiding the object's own fill, stroke or shadow (the eye in each list) ───

type PaintKey = 'fill' | 'stroke' | 'shadow'
type Serialized = string | Record<string, any> | null
export type HiddenPaints = Partial<Record<PaintKey, Serialized>>

type HidingHost = FabricObject & { hiddenPaints?: HiddenPaints }

const serialize = (value: unknown): Serialized => {
  if (!value) return null
  if (typeof value === 'string') return value
  const object = value as { toObject?: () => Record<string, any> }
  return typeof object.toObject === 'function' ? object.toObject() : null
}

export const isPaintHidden = (object: unknown, key: PaintKey) => {
  const hidden = (object as HidingHost | undefined)?.hiddenPaints
  return !!hidden && Object.prototype.hasOwnProperty.call(hidden, key)
}

/** The stored value of a hidden paint (a color string, or serialized gradient / pattern / shadow). */
export const hiddenPaint = (object: unknown, key: PaintKey) => (object as HidingHost | undefined)?.hiddenPaints?.[key] ?? null

/**
 * Hides one of the object's own paints by moving it aside into
 * `hiddenPaints`, so it is really gone from rendering and every export,
 * and comes back unchanged. A hidden fill becomes transparent rather than
 * empty, so text keeps drawing its fill layers.
 */
export const hidePaint = (object: FabricObject, key: PaintKey) => {
  const host = object as HidingHost
  if (isPaintHidden(host, key)) return {}
  const hiddenPaints = { ...(host.hiddenPaints ?? {}), [key]: serialize((host as any)[key]) }
  const props: Record<string, any> = { hiddenPaints, dirty: true }
  props[key] = key === 'fill' ? 'transparent' : null
  host.set(props)
  return props
}

/** Brings back a paint hidden with `hidePaint` (gradients, patterns and shadows are revived). */
export const showPaint = async (object: FabricObject, key: PaintKey) => {
  const host = object as HidingHost
  if (!isPaintHidden(host, key)) return {}
  const stored = host.hiddenPaints![key]
  const { [key]: _removed, ...rest } = host.hiddenPaints!
  let value: unknown = stored
  if (stored && typeof stored === 'object') {
    if (key === 'shadow') {
      value = new Shadow(stored)
    } else {
      value = (await util.enlivenObjectEnlivables<Record<string, unknown>>({ [key]: stored }))[key]
    }
  }
  const props: Record<string, any> = { hiddenPaints: Object.keys(rest).length ? rest : undefined, dirty: true }
  props[key] = value ?? (key === 'fill' ? '' : null)
  host.set(props)
  return props
}

/** Forgets a hidden paint (used when the paint itself is removed from the list). */
export const dropHiddenPaint = (object: FabricObject, key: PaintKey) => {
  const host = object as HidingHost
  if (!isPaintHidden(host, key)) return
  const { [key]: _removed, ...rest } = host.hiddenPaints!
  host.set({ hiddenPaints: Object.keys(rest).length ? rest : undefined })
}

/**
 * Text: paints the fill layers over one glyph, in that glyph's own font
 * (rich text can mix sizes and faces). Call after the glyph's fill pass.
 */
export const renderTextFillLayers = (
  text: { effects?: EffectItem[] } & Record<string, any>,
  ctx: CanvasRenderingContext2D,
  lineIndex: number,
  charIndex: number,
  char: string,
  left: number,
  top: number,
) => {
  const layers = text.effects?.filter((item) => item.type === EFFECT_FILL && item.visible !== false && item.fill)
  if (!layers?.length) return
  const style = text.getCompleteStyleDeclaration(lineIndex, charIndex)
  ctx.save()
  ctx.font = text._getFontDeclaration(style)
  const y = top + (style.deltaY || 0)
  for (const item of layers) {
    ctx.fillStyle = item.fill!
    ctx.fillText(char, left, y)
  }
  ctx.restore()
}

// ─── Resizing ───

const round2 = (value: number) => Math.round(value * 100) / 100

/**
 * Classes whose handle-resizes are turned into real sizes (font size, width,
 * stroke, shadows ...) when the drag ends, instead of staying as a scale.
 * Everything else keeps its scale, so its numbers don't change on release.
 */
const SCALE_BAKING_TYPES = ['textbox', 'text', 'i-text', 'itext', 'ArcText', 'VerticalText']

export const bakesScale = (object: unknown) =>
  SCALE_BAKING_TYPES.includes(String((object as { type?: string } | null | undefined)?.type))

type ShadowValues = { blur?: number; offsetX?: number; offsetY?: number }

const scaleShadowValues = <T extends ShadowValues>(shadow: T, scaleX: number, scaleY: number): T => ({
  ...shadow,
  blur: round2((shadow.blur || 0) * (scaleX + scaleY) / 2),
  offsetX: round2((shadow.offsetX || 0) * scaleX),
  offsetY: round2((shadow.offsetY || 0) * scaleY),
})

/**
 * The stroke width, shadow and paint layers an object should have once a
 * resize by `scaleX` / `scaleY` is turned into real sizes (text's font size,
 * for one). While the handles are dragged, fabric draws all of them scaled
 * with the object; these values keep them that size afterwards, so nothing
 * jumps when the mouse is released. Strokes follow the height, like the font
 * size; shadows scale the way fabric scales them (blur by the average of the
 * two, each offset by its own axis). Returns the props to `set`.
 */
export const scaledPaints = (object: FabricObject, scaleX: number, scaleY: number): Record<string, any> => {
  const sx = Math.abs(scaleX)
  const sy = Math.abs(scaleY)
  if (sx === 1 && sy === 1) return {}
  const host = object as HidingHost & { effects?: EffectItem[] }
  const props: Record<string, any> = {}

  // A uniform stroke or non-scaling shadow kept its size during the drag
  if (object.strokeWidth && !object.strokeUniform) props.strokeWidth = round2(object.strokeWidth * sy)

  const shadow = object.shadow
  if (shadow && !shadow.nonScaling) props.shadow = new Shadow(scaleShadowValues(shadow.toObject() as ShadowValues, sx, sy))

  // A hidden shadow comes back at the size it would have had
  const hiddenShadow = host.hiddenPaints?.shadow
  if (hiddenShadow && typeof hiddenShadow === 'object' && !hiddenShadow.nonScaling) {
    props.hiddenPaints = { ...host.hiddenPaints, shadow: scaleShadowValues(hiddenShadow, sx, sy) }
  }

  if (host.effects?.length) {
    props.effects = host.effects.map((item) => {
      if (item.type === EFFECT_SHADOW) return scaleShadowValues(item, sx, sy)
      if (item.type !== EFFECT_STROKE) return item
      const next = { ...item, strokeWidth: round2((item.strokeWidth || 0) * sy) }
      if (item.offsetX !== undefined) next.offsetX = round2(item.offsetX * sx)
      if (item.offsetY !== undefined) next.offsetY = round2(item.offsetY * sy)
      return next
    })
  }
  return props
}

/**
 * What the sidebar should show for an object's stroke width, shadows and paint
 * layers right now. While a handle resizes a text, those are drawn scaled with
 * it, so this returns the sizes they'll have once the resize is baked: the
 * numbers then move with the handle, and don't jump on release. Empty at rest
 * and for objects that keep their scale. Reading it tracks `scaleX` / `scaleY`
 * (reactive on every element), so a computed using it follows the drag.
 */
export const livePaints = (object: FabricObject | null | undefined): Record<string, any> => {
  if (!object || !bakesScale(object)) return {}
  // Nothing is baked when the font size would drop to nothing (normalizeTextScale)
  const size = Math.round(((object as { fontSize?: number }).fontSize ?? NaN) * object.scaleY)
  return size > 0 ? scaledPaints(object, object.scaleX, object.scaleY) : {}
}

/** The font size a text shows while it's resized: the one it'll have when the drag ends */
export const bakedFontSize = (object: FabricObject & { fontSize?: number }): number | undefined => {
  const fontSize = object.fontSize
  if (!fontSize || !bakesScale(object) || (object.scaleY === 1 && object.scaleX === 1)) return fontSize
  const size = Math.round(fontSize * object.scaleY)
  return size > 0 ? size : fontSize
}
