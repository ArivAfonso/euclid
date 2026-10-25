import { FabricObject, classRegistry } from 'fabric'
import type { MathLayout, MathStyle } from '@/utils/math/types'
import {
  EMPTY_LAYOUT,
  LAYOUT_KEYS,
  MATH_STYLE_PROPS,
  ensureMathEngine,
  layoutMath,
  mathBoxSize,
  mathEngineReady,
  mathStyleFromProps,
  mathStyleToProps,
  normalizeMathStyle,
  paintMathBox,
} from '@/utils/math'

/** Fired on window when a formula is double-clicked, so the editor can open it. */
export const MATH_EDIT_EVENT = 'euclid:math-edit'

const EPSILON = 1e-3

/**
 * A LaTeX formula on the canvas. The LaTeX and its style live on the object and
 * serialize with it; KaTeX lays it out once and it is painted as vector glyphs,
 * so it is sharp at any zoom and restyling it doesn't re-render anything.
 */
export class MathFormula extends FabricObject {
  static type = 'Math'

  static cacheProperties = [...FabricObject.cacheProperties, 'mathExpression', ...MATH_STYLE_PROPS]

  declare mathExpression: string
  declare mathFontSize: number
  declare mathColor: string
  declare mathWeight: number
  declare mathDisplay: boolean
  declare mathAlign: MathStyle['align']
  declare mathLineSpacing: number
  declare mathBackgroundColor: string
  declare mathRadius: number
  declare mathPadding: number
  /** Why the LaTeX doesn't parse (the last good layout stays on the page). */
  declare mathError: string | null
  declare _mathLayout: MathLayout
  declare _mathLayoutKey: string

  constructor(options: Record<string, any> = {}) {
    const style = mathStyleFromProps(options)
    super({ strokeWidth: 0, stroke: null, fill: '', ...options, ...mathStyleToProps(style) })
    this.mathExpression = String(options.mathExpression ?? '')
    this.mathError = null
    this._mathLayout = EMPTY_LAYOUT
    this._mathLayoutKey = ''
    this.set({ objectCaching: true, lockScalingFlip: true })
    // Side handles would stretch the glyphs; corners scale the formula evenly.
    this.setControlsVisibility({ ml: false, mr: false, mt: false, mb: false })
    this.relayout()
    if (!mathEngineReady()) {
      ensureMathEngine().then(() => {
        this.relayout()
        this.canvas?.requestRenderAll()
      }, () => undefined)
    }
    this.on('mousedblclick', () => {
      if (typeof window !== 'undefined') window.dispatchEvent(new CustomEvent(MATH_EDIT_EVENT, { detail: { id: (this as any).id } }))
    })
  }

  get mathStyle(): MathStyle {
    return mathStyleFromProps(this as any)
  }

  /** Change the LaTeX and / or style. Only layout options make KaTeX run again. */
  setMath(patch: { expression?: string; style?: Partial<MathStyle> }) {
    const next = normalizeMathStyle({ ...this.mathStyle, ...patch.style })
    if (patch.expression !== undefined) this.mathExpression = patch.expression
    Object.assign(this, mathStyleToProps(next))
    this.relayout()
  }

  /** Lay the formula out again (when needed) and fit the box to it, keeping its centre. */
  relayout() {
    // Until KaTeX has loaded there is nothing to measure: keep the saved size.
    if (!mathEngineReady()) return
    const style = this.mathStyle
    const key = `${LAYOUT_KEYS.map((k) => style[k]).join('|')}|${this.mathExpression}`
    if (key !== this._mathLayoutKey || this._mathLayout === EMPTY_LAYOUT) {
      const { layout, error } = layoutMath(this.mathExpression, style)
      // Keep the last good formula on the page while the LaTeX has an error.
      if (!error || this._mathLayout === EMPTY_LAYOUT) this._mathLayout = layout
      this.mathError = error
      this._mathLayoutKey = key
    }
    const { width, height } = mathBoxSize(this._mathLayout, style)
    if (Math.abs(width - this.width) > EPSILON || Math.abs(height - this.height) > EPSILON) {
      const center = this.getRelativeCenterPoint()
      this.set({ width, height })
      this.setPositionByOrigin(center, 'center', 'center')
      this.setCoords()
    }
    this.dirty = true
    this.fire('math:changed' as any, { target: this } as any)
  }

  /**
   * Turn an even corner drag into a real font size (and padding, corners, border),
   * so the formula keeps scale 1 and the panel shows its true size.
   */
  bakeScale(): boolean {
    if (this.group) return false
    const sx = this.scaleX
    const sy = this.scaleY
    if (Math.abs(sx - 1) < EPSILON && Math.abs(sy - 1) < EPSILON) return false
    if (Math.abs(sx - sy) > EPSILON) return false
    const center = this.getRelativeCenterPoint()
    const style = this.mathStyle
    const round = (v: number) => Math.round(v * 100) / 100
    this.set({ scaleX: 1, scaleY: 1, strokeWidth: round(this.strokeWidth * sx) })
    this.setMath({ style: { fontSize: round(style.fontSize * sx), padding: round(style.padding * sx), radius: round(style.radius * sx) } })
    this.setPositionByOrigin(center, 'center', 'center')
    this.setCoords()
    return true
  }

  override _render(ctx: CanvasRenderingContext2D) {
    const w = this.width
    const h = this.height
    paintMathBox(ctx, this._mathLayout, this.mathStyle, -w / 2, -h / 2, {
      width: w,
      height: h,
      frame: this.stroke ? { stroke: String(this.stroke), strokeWidth: this.strokeWidth, lineJoin: this.strokeLineJoin } : null,
    })
  }

  override toObject(propertiesToInclude: any[] = []): any {
    return {
      ...(super.toObject as any)(propertiesToInclude),
      mathExpression: this.mathExpression,
      ...mathStyleToProps(this.mathStyle),
    }
  }

  /** SVG export: the formula as a high-resolution picture (KaTeX's fonts don't travel with the file). */
  override _toSVG(): string[] {
    const pad = this.stroke ? this.strokeWidth / 2 : 0
    const w = this.width + pad * 2
    const h = this.height + pad * 2
    const scale = Math.max(2, Math.min(6, 4096 / Math.max(w, h, 1)))
    const canvas = document.createElement('canvas')
    canvas.width = Math.max(1, Math.ceil(w * scale))
    canvas.height = Math.max(1, Math.ceil(h * scale))
    const ctx = canvas.getContext('2d')
    if (!ctx) return []
    ctx.scale(scale, scale)
    ctx.translate(w / 2, h / 2)
    this._render(ctx)
    return [`<image x="${-w / 2}" y="${-h / 2}" width="${w}" height="${h}" preserveAspectRatio="none" xlink:href="${canvas.toDataURL('image/png')}"></image>\n`]
  }

  /** Wait for KaTeX and its fonts so the formula is laid out exactly on load. */
  static async fromObject(object: any, options?: any): Promise<any> {
    await ensureMathEngine().catch(() => undefined)
    return this._fromObject(object, options)
  }
}

classRegistry.setClass(MathFormula, MathFormula.type)
