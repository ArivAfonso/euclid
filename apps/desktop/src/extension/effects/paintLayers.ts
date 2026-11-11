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

const drawShadowLayer = (object: LayerHost, ctx: CanvasRenderingContext2D, item: EffectItem) => {
  // Canvas shadows ignore the transform: scale them to object units by hand,
  // and draw the shape itself far off so only its shadow shows (a fill with
  // transparency would otherwise be painted twice).
  const m = ctx.getTransform()
  const scaleX = Math.hypot(m.a, m.b) || 1
  const scaleY = Math.hypot(m.c, m.d) || 1
  renderPass(object, ctx, -OFFSCREEN, 0, (c) => {
    c.save()
    c.shadowColor = item.shadowColor || 'rgba(0, 0, 0, 0.25)'
    c.shadowBlur = (item.blur || 0) * (scaleX + scaleY) / 2
    c.shadowOffsetX = OFFSCREEN * m.a + (item.offsetX || 0) * scaleX
    c.shadowOffsetY = OFFSCREEN * m.b + (item.offsetY || 0) * scaleY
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
