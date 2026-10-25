import type { MathLayout, MathPathItem, MathStyle } from './types'
import { weightStroke } from './style'

/** A border around the formula's box (the object's stroke). */
export interface MathFrame {
  stroke: string
  strokeWidth: number
  lineJoin?: CanvasLineJoin
}

/** Size of a formula's box in px: the formula plus padding. */
export const mathBoxSize = (layout: MathLayout, style: Pick<MathStyle, 'fontSize' | 'padding'>) => ({
  width: Math.max(1, layout.width * style.fontSize + style.padding * 2),
  height: Math.max(1, layout.height * style.fontSize + style.padding * 2),
})

const paths = new WeakMap<MathPathItem, Path2D>()
const pathOf = (item: MathPathItem) => {
  let p = paths.get(item)
  if (!p) {
    p = new Path2D(item.d)
    paths.set(item, p)
  }
  return p
}

const roundRect = (ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) => {
  const radius = Math.max(0, Math.min(r, w / 2, h / 2))
  ctx.beginPath()
  if (radius > 0 && typeof ctx.roundRect === 'function') {
    ctx.roundRect(x, y, w, h, radius)
  } else if (radius > 0) {
    ctx.moveTo(x + radius, y)
    ctx.arcTo(x + w, y, x + w, y + h, radius)
    ctx.arcTo(x + w, y + h, x, y + h, radius)
    ctx.arcTo(x, y + h, x, y, radius)
    ctx.arcTo(x, y, x + w, y, radius)
    ctx.closePath()
  } else {
    ctx.rect(x, y, w, h)
  }
}

/**
 * Paint the formula itself with its top-left at (x, y). `weight` thickens every
 * glyph, bar and path with a stroke in the same color (layout stays unchanged).
 */
export const paintFormula = (
  ctx: CanvasRenderingContext2D,
  layout: MathLayout,
  x: number,
  y: number,
  style: Pick<MathStyle, 'fontSize' | 'color' | 'weight'>,
) => {
  const fs = style.fontSize
  const bold = weightStroke(style.weight) * fs
  ctx.save()
  ctx.textAlign = 'left'
  ctx.textBaseline = 'alphabetic'
  ctx.lineJoin = 'round'
  ctx.lineCap = 'round'
  let font = ''
  for (const item of layout.items) {
    const color = item.color ?? style.color
    switch (item.k) {
      case 'text': {
        const next = `${item.face} ${item.size * fs}px ${item.family}`
        if (next !== font) {
          ctx.font = next
          font = next
        }
        const tx = x + item.x * fs
        const ty = y + item.y * fs
        ctx.fillStyle = color
        ctx.fillText(item.text, tx, ty)
        if (bold > 0) {
          ctx.strokeStyle = color
          ctx.lineWidth = bold
          ctx.strokeText(item.text, tx, ty)
        }
        break
      }
      case 'rect': {
        ctx.fillStyle = color
        const rx = x + item.x * fs - bold / 2
        const ry = y + item.y * fs - bold / 2
        const rw = item.w * fs + bold
        const rh = item.h * fs + bold
        if (item.dashed) {
          // A dashed rule: dashes along its long side.
          const horizontal = rw >= rh
          const t = horizontal ? rh : rw
          const len = horizontal ? rw : rh
          const dash = t * 3
          for (let p = 0; p < len; p += dash * 2) {
            const l = Math.min(dash, len - p)
            if (horizontal) ctx.fillRect(rx + p, ry, l, rh)
            else ctx.fillRect(rx, ry + p, rw, l)
          }
        } else {
          ctx.fillRect(rx, ry, rw, rh)
        }
        break
      }
      case 'path': {
        ctx.save()
        if (item.clip) {
          const pad = bold / 2
          ctx.beginPath()
          ctx.rect(x + item.clip[0] * fs - pad, y + item.clip[1] * fs - pad, item.clip[2] * fs + pad * 2, item.clip[3] * fs + pad * 2)
          ctx.clip()
        }
        const [a, b, c, d, e, f] = item.m
        ctx.translate(x, y)
        ctx.scale(fs, fs)
        ctx.transform(a, b, c, d, e, f)
        // Stroke widths are in path units: undo the path's own scale.
        const unit = Math.sqrt(Math.abs(a * d - b * c)) * fs || 1
        const path = pathOf(item)
        if (item.mode === 'fill') {
          ctx.fillStyle = color
          ctx.fill(path)
          if (bold > 0) {
            ctx.strokeStyle = color
            ctx.lineWidth = bold / unit
            ctx.stroke(path)
          }
        } else {
          ctx.strokeStyle = color
          ctx.lineWidth = (item.lineWidth ?? 1) + bold / unit
          ctx.lineCap = 'butt'
          ctx.stroke(path)
        }
        ctx.restore()
        break
      }
    }
  }
  ctx.restore()
}

/**
 * Paint a formula's whole box at (left, top): background, border and formula,
 * the formula centred in the box. Used by the canvas object and every preview.
 */
export const paintMathBox = (
  ctx: CanvasRenderingContext2D,
  layout: MathLayout,
  style: MathStyle,
  left: number,
  top: number,
  options: { width?: number; height?: number; frame?: MathFrame | null } = {},
) => {
  const size = mathBoxSize(layout, style)
  const width = options.width ?? size.width
  const height = options.height ?? size.height
  const frame = options.frame && options.frame.stroke && options.frame.strokeWidth > 0 ? options.frame : null
  if (style.background || frame) roundRect(ctx, left, top, width, height, style.radius)
  if (style.background) {
    ctx.fillStyle = style.background
    ctx.fill()
  }
  if (frame) {
    ctx.save()
    ctx.strokeStyle = frame.stroke
    ctx.lineWidth = frame.strokeWidth
    ctx.lineJoin = frame.lineJoin ?? 'miter'
    ctx.stroke()
    ctx.restore()
  }
  const x = left + (width - layout.width * style.fontSize) / 2
  const y = top + (height - layout.height * style.fontSize) / 2
  paintFormula(ctx, layout, x, y, style)
}
