import { Color, Gradient as OriginGradient, classRegistry } from 'fabric'

/**
 * Fabric gradient plus an angular (`conic`) type.
 *
 * A conic gradient sweeps clockwise around `coords.x1 / y1`, starting along
 * the +x axis of its space; `gradientTransform` places and turns it (see
 * `gradientOptions` in utils/gradientGeometry).
 */
export class Gradient extends OriginGradient<any, any> {
  constructor(options: any) {
    super(options)
  }

  get isConic() {
    return (this.type as string) === 'conic'
  }

  toLive(ctx: CanvasRenderingContext2D): CanvasGradient {
    if (!this.isConic) return super.toLive(ctx)
    const { x1 = 0, y1 = 0 } = this.coords as { x1?: number; y1?: number }
    // Canvas implementations without conic support get a plain sweep across the circle
    const gradient = typeof ctx.createConicGradient === 'function'
      ? ctx.createConicGradient(0, x1, y1)
      : ctx.createLinearGradient(x1 - 1, y1, x1 + 1, y1)
    this.colorStops.forEach(({ color, opacity, offset }) => {
      gradient.addColorStop(offset, opacity !== undefined ? new Color(color).setAlpha(opacity).toRgba() : color)
    })
    return gradient
  }

  /** SVG has no conic gradient: export an approximate linear sweep across the circle. */
  toSVG(object: any, options?: any): string {
    if (!this.isConic) return super.toSVG(object, options)
    const approximation = new OriginGradient({
      ...(this.toObject() as any),
      type: 'linear',
      coords: { x1: -1, y1: 0, x2: 1, y2: 0 },
    })
    // Same id, so the object's `fill="url(#…)"` still points at it
    ;(approximation as any).id = this.id
    return approximation.toSVG(object, options)
  }
}

// Saved fills are revived through the 'gradient' entry, so this covers loading too
classRegistry.setClass(Gradient, 'gradient')
classRegistry.setClass(Gradient, 'linear')
classRegistry.setClass(Gradient, 'radial')
classRegistry.setClass(Gradient, 'conic')
