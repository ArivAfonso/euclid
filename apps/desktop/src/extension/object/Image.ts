import { hasIndividualCorners, getCornerRadii, applyIndividualCornerClip } from '@/extension/util/cornerClip'
import { ClipPathType } from '@/configs/images'
import { strokeImage } from '@/extension/effects/image.stroke'
import { shadowImage } from '@/extension/effects/image.shadow'
import { setMaskCanvas } from '@/extension/effects/image.mask'
import { addCropImageInteractions, isolateObjectForEdit } from '@/extension/mixins/cropping.mixin'
import { 
  croppingControlSet, 
  flipXCropControls, 
  flipXYCropControls, 
  flipYCropControls 
} from '@/extension/controls/cropping/cropping.controls'
import { 
  Image as OriginImage, 
  Point, 
  Object as FabricObject, 
  util, 
  classRegistry,
  TPointerEventInfo, 
  TPointerEvent, 
  ImageProps, 
  TClassProperties, 
  ImageSource, 
  TOptions 
} from 'fabric'
import { EffectItem } from '@/types/common'
import { Mask } from '@/types/elements'
import type { Abortable } from 'fabric'
import { getSourceSize, stepDownscale } from '@/utils/downscale'

/** Below this on-screen scale a single bilinear pass starts dropping source pixels. */
const STEP_DOWNSCALE_THRESHOLD = 0.5
/** A cached downscale is reused while it is at most this much larger than needed. */
const STEP_DOWNSCALE_TOLERANCE = 1.25


export class Image extends OriginImage {
  public isCropping?: false
  public cropKey?: ClipPathType
  public cropPath?: string
  public cropSize?: number
  public originWidth?: number
  public originHeight?: number
  public effects?: EffectItem[]
  public groupMask?: Mask
  private _isBakingEffects = false
  private _downscaleCache?: { source: CanvasImageSource; canvas: HTMLCanvasElement }
  /** Effects and masks are baked into the pixels after loading; see whenReady */
  private _pendingWork: Promise<unknown>[] = []
  constructor(element: ImageSource, options?: any) {
    super(element, { filters: [], ...options });
    this.effects = options?.effects
    this.groupMask = options?.groupMask
    this.trackPending(this.renderEffects())
    this.on('mousedblclick', this.doubleClickHandler.bind(this))
  }

  /** Remember asynchronous work that changes how the image looks */
  trackPending(work: Promise<unknown>) {
    this._pendingWork.push(work)
  }

  /**
   * Resolves once the effects and mask started at load time are baked in.
   * Off-screen renders (export, thumbnails, print) wait for it; the editor just
   * re-renders when the work lands.
   */
  whenReady(): Promise<void> {
    return Promise.allSettled(this._pendingWork).then(() => undefined)
  }

  public doubleClickHandler(e: TPointerEventInfo<TPointerEvent>) {
    if (!this.canvas || !e.target || e.target !== this || (e.target.lockMovementX && e.target.lockMovementY)) return
    this.set({__isCropping: true, clipPath: undefined})
    this.canvas.setActiveObject(this as any)
    this.canvas.requestRenderAll()
  }

  public get __isCropping() {
    return this.isCropping
  }

  public set __isCropping(value) {
    this.isCropping = value
    if (this.__isCropping) {
      this.onMousedbclickEvent()
    }
  }

  public onMousedbclickEvent() {
    const fabricCanvas = this.canvas
    if (!fabricCanvas) return
    fabricCanvas.defaultCursor = 'move';
    isolateObjectForEdit(this as any)
    this.lastEventTop = this.top
    this.lastEventLeft = this.left;
    this.setupDragMatrix();
    this.bindCropModeHandlers();
    this.controls = croppingControlSet;
    if (this.flipX && !this.flipY) {
      this.controls = flipXCropControls;
    }
    if (this.flipY && !this.flipX) {
      this.controls = flipYCropControls;
    }
    if (this.flipX && this.flipY) {
      this.controls = flipXYCropControls;
    }
    if (this.scaleX != this.scaleY) {
      this.setControlsVisibility({tlS: false, trS: false, blS: false, brS: false});
    } 
    else {
      this.setControlsVisibility({tlS: true, trS: true, blS: true, brS: true});
    }
    this.setCoords();
    fabricCanvas.centeredKey = null;
    fabricCanvas.altActionKey = null;
    fabricCanvas.selection = false;
  }

  get _cropKey() {
    return this.cropKey
  }

  set _cropKey(key) {
    this.cropSize = Math.min(this.width, this.height)
    if (this.cropKey !== key && key) {
      this.clipPath = undefined
    }
    this.cropKey = key
    this.setCropCoords(this.cropSize, this.cropSize)
  }

  // Initialization
  initEffects () {
    // Cache original fields once so repeated effect renders are idempotent
    // (re-baking from the pristine source instead of the already-baked one).
    if (!this.effects) return
    if (!this.originSrc) {
      this.originWidth = this.width
      this.originHeight = this.height
      this.originSrc = this.getSrc()
    }
  }

  setCropCoords(width: number, height: number) {
    if (!this.clipPath) {
      const left = this.left + this.getOriginalElementWidth() / 2 - width / 2
      const top = this.top + this.getOriginalElementHeight() / 2 - height / 2
      this.cropX = left - this.left
      this.cropY = top - this.top
      this.width = width
      this.height = height
    }
  }

  getOriginalElementWidth() {
    // @ts-ignore
    return this._originalElement ? this._originalElement.naturalWidth || this._originalElement.width : 0;
  }

  getOriginalElementHeight() {
    // @ts-ignore
    return this._originalElement ? this._originalElement.naturalHeight || this._originalElement.height : 0;
  }

  getElementWidth() {
    // @ts-ignore
    return this._element ? this._element.naturalWidth || this._element.width : 0;
  }

  getElementHeight() {
    // @ts-ignore
    return this._element ? this._element.naturalHeight || this._element.height : 0;
  }

  _getOriginalTransformedDimensions(options: any = {}): Point {
    const dimOptions = {
      scaleX: this.scaleX,
      scaleY: this.scaleY,
      skewX: this.skewX,
      skewY: this.skewY,
      width: this.getOriginalElementWidth(),
      height: this.getOriginalElementHeight(),
      strokeWidth: this.strokeWidth,
      ...options,
    };
    // stroke is applied before/after transformations are applied according to `strokeUniform`
    const strokeWidth = dimOptions.strokeWidth;
    let preScalingStrokeValue = strokeWidth, postScalingStrokeValue = 0;

    if (this.strokeUniform) {
      preScalingStrokeValue = 0;
      postScalingStrokeValue = strokeWidth;
    }
    const dimX = dimOptions.width + preScalingStrokeValue,
      dimY = dimOptions.height + preScalingStrokeValue,
      noSkew = dimOptions.skewX === 0 && dimOptions.skewY === 0;
    let finalDimensions;
    if (noSkew) {
      finalDimensions = new Point(dimX * dimOptions.scaleX, dimY * dimOptions.scaleY);
    } 
    else {
      finalDimensions = util.sizeAfterTransform(dimX, dimY, dimOptions);
    }

    return finalDimensions.scalarAdd(postScalingStrokeValue);
  }

  _render(ctx: CanvasRenderingContext2D) {
    // ctx can be either the cacheCtx or the main ctx.
    // we want to disable shadow on the main one since on the cache the shadow is never set.
    // this._setCStroke(ctx);
    // const originalstrokeWidth = this.strokeWidth;
    const width = this.width || 0;
    const height = this.height || 0;
    const elementToDraw = this._element;
    ctx.save();
    if (this.__isCropping) {
      this._removeShadow(ctx); // main context
      ctx.globalAlpha = 0.5;
      const elWidth = this.getElementWidth();
      const elHeight = this.getElementHeight();
      const imageCopyX = -(this.cropX || 0) - width / 2;
      const imageCopyY = -(this.cropY || 0) - height / 2;
      ctx.drawImage(
        elementToDraw,
        imageCopyX,
        imageCopyY,
        elWidth,
        elHeight,
      );
      ctx.globalAlpha = 1;
    }

    // Apply corner radius clip for Image objects (native Fabric Image._render ignores rx/ry)
    if (!this.__isCropping) {
      const radii = getCornerRadii(this)
      const hasIndividual = hasIndividualCorners(this)

      if (hasIndividual) {
        ctx.save()
        applyIndividualCornerClip(ctx, width, height, radii)
        super._render(ctx)
        ctx.restore()
      } else {
        const rx = (this as any).rx as number | undefined
        const ry = (this as any).ry as number | undefined
        const hasUniform = (rx !== undefined && rx > 0) || (ry !== undefined && ry > 0)
        if (hasUniform && width > 0 && height > 0) {
          const r = Math.min(rx ?? ry ?? 0, width / 2, height / 2)
          ctx.save()
          ctx.beginPath()
          if (typeof (ctx as any).roundRect === 'function') {
            (ctx as any).roundRect(-width / 2, -height / 2, width, height, r)
          } else {
            const x = -width / 2
            const y = -height / 2
            const w = width
            const h = height
            ctx.moveTo(x + r, y)
            ctx.lineTo(x + w - r, y)
            ctx.arcTo(x + w, y, x + w, y + r, r)
            ctx.lineTo(x + w, y + h - r)
            ctx.arcTo(x + w, y + h, x + w - r, y + h, r)
            ctx.lineTo(x + r, y + h)
            ctx.arcTo(x, y + h, x, y + h - r, r)
            ctx.lineTo(x, y + r)
            ctx.arcTo(x, y, x + r, y, r)
            ctx.closePath()
          }
          ctx.clip()
          super._render(ctx)
          ctx.restore()
        } else {
          super._render(ctx)
        }
      }
    } else {
      super._render(ctx)
    }
    this._drawCroppingLines(ctx)
    this._drawCroppingPath(ctx)
    ctx.restore();
  }

  /**
   * Draw strongly-minified images from a progressively downscaled copy instead
   * of letting the browser shrink them in one bilinear pass (see utils/downscale).
   */
  _renderFill(ctx: CanvasRenderingContext2D) {
    const downscaled = this._getStepDownscaled()
    if (!downscaled) return super._renderFill(ctx)

    // Temporarily draw from the smaller copy; _filterScaling maps object
    // coordinates (incl. crop) onto the drawn element, so scale it to match.
    const self = this as any
    const element = self._element
    const filterScalingX = self._filterScalingX
    const filterScalingY = self._filterScalingY
    const { width, height } = getSourceSize(element)
    self._element = downscaled
    self._filterScalingX = filterScalingX * (downscaled.width / width)
    self._filterScalingY = filterScalingY * (downscaled.height / height)
    try {
      super._renderFill(ctx)
    } finally {
      self._element = element
      self._filterScalingX = filterScalingX
      self._filterScalingY = filterScalingY
    }
  }

  private _getStepDownscaled(): HTMLCanvasElement | undefined {
    const self = this as any
    const element = self._element as CanvasImageSource | undefined
    if (!element || !this.imageSmoothing || this.__isCropping) return

    // Total scaling already includes canvas zoom, retina and export multiplier.
    const scale = this.getTotalObjectScaling()
    const relX = Math.abs(scale.x) / self._filterScalingX
    const relY = Math.abs(scale.y) / self._filterScalingY
    if (!(relX > 0 && relY > 0) || (relX >= STEP_DOWNSCALE_THRESHOLD && relY >= STEP_DOWNSCALE_THRESHOLD)) return

    const { width, height } = getSourceSize(element as HTMLImageElement)
    if (!width || !height) return
    const targetW = Math.max(1, Math.ceil(width * Math.min(relX, 1)))
    const targetH = Math.max(1, Math.ceil(height * Math.min(relY, 1)))

    const cached = this._downscaleCache
    const fits = (have: number, need: number) => have >= need && have <= need * STEP_DOWNSCALE_TOLERANCE
    if (cached && cached.source === element && fits(cached.canvas.width, targetW) && fits(cached.canvas.height, targetH)) {
      return cached.canvas
    }

    // Rebuilding every frame while the user drags a scale handle is too costly;
    // fall back to the plain draw and catch up on the next idle render.
    if (this.isMoving || (this.canvas as any)?._currentTransform?.target === this) return

    try {
      const canvas = stepDownscale(element as HTMLImageElement, { width: targetW, height: targetH })
      this._downscaleCache = { source: element, canvas }
      return canvas
    } catch {
      // Tainted / undecodable sources: keep the browser's default path.
      return
    }
  }

  dispose() {
    super.dispose()
    this._downscaleCache = undefined
  }

  drawBorders(ctx: CanvasRenderingContext2D, options:any, styleOverride:any) {
    this._renderCroppingBorders(ctx);
    super.drawBorders(ctx, options, styleOverride);
  }

  async renderEffects(type?: string) {
    if (this.effects) {
      this.initEffects()
      this._isBakingEffects = true
      try {
        if (this.originSrc) await this.setSrc(this.originSrc)
        for (let i = 0; i < this.effects.length; i++) {
          const item = this.effects[i]
          if (item.visible === false) continue
          if (item.type === 1) {
            await shadowImage(item, this)
          } else if (item.type === 0) {
            await strokeImage(item, this, type)
          }
        }
        this.canvas?.renderAll()
      } finally {
        this._isBakingEffects = false
      }
    }
  }

  // Keep the effects origin in sync when the source is swapped externally
  // (replace image, filters, masks). Internal effect baking is skipped so the
  // pristine source is never overwritten by a baked canvas.
  async setSrc(src: string, options?: { crossOrigin?: string; signal?: AbortSignal }) {
    const prevSrc = this.getSrc()
    await super.setSrc(src, options)
    if (this.effects && !this._isBakingEffects && src !== prevSrc) {
      this.originSrc = src
      this.originWidth = this.width
      this.originHeight = this.height
    }
  }

  async renderMask() {
    if (this.mask || this.groupMask) {
      await setMaskCanvas(this)
    }
  }

  _renderCroppingBorders(ctx: CanvasRenderingContext2D) {
    if (this.__isCropping) {
      ctx.save();
      const multX = this.canvas?.viewportTransform[0] || 1;
      const multY = this.canvas?.viewportTransform[3] || 1;
      const scaling = this.getObjectScaling();
      if (this.flipX) {
        scaling.x *= -1;
      }
      if (this.flipY) {
        scaling.y *= -1;
      }
      const elWidth = (this.getElementWidth()) * multX * scaling.x;
      const elHeight = (this.getElementHeight()) * multY * scaling.y;
      const { width, height } = this;
      const imageCopyX = (-this.cropX - width / 2) * multX * scaling.x;
      const imageCopyY = (-this.cropY - height / 2) * multY * scaling.y;
      ctx.strokeStyle = FabricObject.prototype.borderColor;
      ctx.strokeRect(imageCopyX, imageCopyY, elWidth, elHeight);
      ctx.restore();
    }
  }
  
  static async fromURL<T extends TOptions<ImageProps>>(url: string, { crossOrigin, signal }: any | undefined, imageOptions: T): Promise<Image> {
    // return util.loadImage(url, options).then((img) => new this(img, options));
    return util.loadImage(url, { crossOrigin, signal, ...imageOptions }).then(
      (img) => new this(img, imageOptions)
    );
  }

  static async fromObject({ filters: f, resizeFilter: rf, src, crossOrigin, ...object }: any, options?: { signal: AbortSignal }): Promise<Image> {
    if (object.originSrc && object.effects) src = object.originSrc
    if (object.originWidth && object.effects) object.width = object.originWidth
    if (object.originHeight && object.effects) object.height = object.originHeight
    return Promise.all([
      util.loadImage(src, { ...options, crossOrigin }),
      f && util.enlivenObjects(f, options),
      rf && util.enlivenObjects([rf], options),
      util.enlivenObjectEnlivables(object, options),
    ]).then(([el, filters = [], [resizeFilter] = [], hydratedProps = {}]) => {
      const image = new this(el, {
        ...object,
        src,
        crossOrigin,
        filters,
        resizeFilter,
        ...hydratedProps,
      });
      image.trackPending(image.renderMask())
      return image
    });
  }

}

const imageDefaultValues: Partial<TClassProperties<Image>> = {
  type: 'Image',
  strokeWidth: 0,
  srcFromAttribute: false,
  minimumScaleTrigger: 0.5,
  cropX: 0,
  cropY: 0,
  imageSmoothing: true,
};

Object.assign(Image.prototype, {
  cacheProperties: [...FabricObject.cacheProperties, 'cropX', 'cropY'],
  ...imageDefaultValues,
  ...addCropImageInteractions()
})

// Images stack outline and shadow layers (baked into the pixels by renderEffects)
;(Image.prototype as any).paintLayerKinds = ['stroke', 'shadow']

classRegistry.setClass(Image)
classRegistry.setSVGClass(Image)


