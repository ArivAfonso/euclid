import { Object as FabricObject, Path as OriginPath, classRegistry, PathProps, SerializedImageProps, SerializedPathProps, util, Image, Control, Point, XY, TPointerEvent, TPointerEventInfo, Transform, Canvas, TComplexPathData } from "fabric";
import { TControlSet } from "@/types/fabric";
import { renderCornerControl } from "@/app/fabricControls";
import {
  Contour, contoursToPath, hasCurvedSegments, insertOutlinePoint, mapContours, nearestOnContours,
  pathToContours, removeOutlinePoint, segmentEnd, setOutlineEdges,
} from "@/utils/pathEdit";
import { withPaintLayers } from '@/extension/effects/paintLayers'

/** Screen px within which a double-click counts as "on" an anchor / the outline. */
const ANCHOR_HIT_RADIUS = 8
const OUTLINE_HIT_MARGIN = 8

type PointRef =
  | { kind: "anchor"; contour: number; anchor: number }
  | { kind: "handle"; contour: number; segment: number; which: "c1" | "c2" }

export class Path extends OriginPath {
  /** True while the shape's outline points are being edited ("Edit points"). */
  public isEditingPoints = false
  /** The outline being edited (path coordinates); empty when not editing. */
  public contours: Contour[] = []
  private savedControls?: TControlSet

  constructor(path: string | TComplexPathData, options?: Partial<PathProps>) {
    super(path, options)
    this.on("mousedblclick", this.onPointDoubleClick)
    this.on("deselected", () => this.exitPointEditing())
  }

  /** Show the outline's anchors (and curve handles) as draggable controls. */
  public enterPointEditing() {
    if (this.isEditingPoints) return
    this.contours = pathToContours(this.path as any)
    if (!this.contours.length) return
    this.isEditingPoints = true
    this.savedControls = this.controls
    this.buildPointControls()
    this.setCoords()
    this.canvas?.requestRenderAll()
  }

  /** Back to the normal resize / rotate handles. */
  public exitPointEditing() {
    if (!this.isEditingPoints) return
    this.isEditingPoints = false
    this.contours = []
    if (this.savedControls) this.controls = this.savedControls
    this.savedControls = undefined
    this.setCoords()
    this.canvas?.requestRenderAll()
  }

  /** Whether any edge is curved (drives the Straight / Curved switch). */
  public hasCurvedEdges() {
    return hasCurvedSegments(this.isEditingPoints ? this.contours : pathToContours(this.path as any))
  }

  /** Make every edge straight, or curve the straight ones smoothly through the existing points. */
  public setEdges(edges: "straight" | "curved") {
    const contours = this.isEditingPoints ? this.contours : pathToContours(this.path as any)
    this.applyContours(setOutlineEdges(contours, edges))
  }

  public getEditPoint(ref: PointRef): XY | undefined {
    const contour = this.contours[ref.contour]
    if (!contour) return undefined
    return ref.kind === "anchor" ? contour.anchors[ref.anchor] : contour.segments[ref.segment]?.[ref.which]
  }

  /** A point of the outline (path coordinates) in viewport (screen) coordinates. */
  public outlineToViewport(point: XY): Point {
    const vpt = this.canvas?.viewportTransform ?? [1, 0, 0, 1, 0, 0]
    return new Point(point.x - this.pathOffset.x, point.y - this.pathOffset.y)
      .transform(util.multiplyTransformMatrices(vpt, this.calcTransformMatrix()))
  }

  private buildPointControls() {
    const controls: TControlSet = {}
    const add = (key: string, ref: PointRef) => {
      controls[key] = new Control({
        positionHandler: (_dim, _matrix, fabricObject) => {
          const shape = fabricObject as Path
          const point = shape.getEditPoint(ref)
          return point ? shape.outlineToViewport(point) : new Point(-9999, -9999)
        },
        actionHandler: moveEditPoint(ref),
        actionName: "modifyPath",
        cursorStyle: "pointer",
        render: ref.kind === "anchor" ? renderCornerControl : renderHandle(ref),
      })
    }
    this.contours.forEach((contour, c) => {
      contour.segments.forEach((segment, s) => {
        if (!segment.c1 || !segment.c2) return
        add(`h${c}-${s}-1`, { kind: "handle", contour: c, segment: s, which: "c1" })
        add(`h${c}-${s}-2`, { kind: "handle", contour: c, segment: s, which: "c2" })
      })
      // Anchors last so they win over a handle lying on top of them
      contour.anchors.forEach((_, a) => add(`a${c}-${a}`, { kind: "anchor", contour: c, anchor: a }))
    })
    this.controls = controls
  }

  /**
   * Write contours back into the path, refit the bounding box and keep the
   * shape exactly where it is on the page.
   */
  public applyContours(contours: Contour[], rebuildControls = true) {
    const ownMatrix = this.calcOwnMatrix()
    const oldOffset = new Point(this.pathOffset.x, this.pathOffset.y)
    this.path = contoursToPath(contours) as any
    this.setBoundingBox()
    // Path coordinates are relative to pathOffset, which just moved with the new bounds
    const centre = new Point(this.pathOffset.x - oldOffset.x, this.pathOffset.y - oldOffset.y).transform(ownMatrix)
    this.setPositionByOrigin(centre, "center", "center")
    if (this.isEditingPoints) {
      this.contours = contours
      if (rebuildControls) this.buildPointControls()
    }
    this.setCoords()
    this.dirty = true
    this.canvas?.requestRenderAll()
  }

  /** While editing: double-click the outline to add a point, or a point to remove it. */
  private onPointDoubleClick = (opt: TPointerEventInfo) => {
    const canvas = this.canvas as Canvas | undefined
    if (!this.isEditingPoints || !canvas || !opt?.e) return
    const pointer = canvas.getViewportPoint(opt.e)
    const screen = mapContours(this.contours, (point) => this.outlineToViewport(point))

    let onAnchor: { contour: number; anchor: number } | null = null
    screen.forEach((contour, c) => contour.anchors.forEach((anchor, a) => {
      if (!onAnchor && Math.hypot(anchor.x - pointer.x, anchor.y - pointer.y) <= ANCHOR_HIT_RADIUS) onAnchor = { contour: c, anchor: a }
    }))

    let next: Contour[] | null
    if (onAnchor) {
      const { contour, anchor } = onAnchor as { contour: number; anchor: number }
      next = removeOutlinePoint(this.contours, contour, anchor)
    } else {
      const hit = nearestOnContours(screen, pointer)
      const { x: scaleX, y: scaleY } = this.getObjectScaling()
      const strokeRadius = ((this.stroke ? this.strokeWidth : 0) * Math.max(Math.abs(scaleX), Math.abs(scaleY)) * canvas.getZoom()) / 2
      if (!hit || hit.distance > strokeRadius + OUTLINE_HIT_MARGIN) return
      next = insertOutlinePoint(this.contours, hit.contour, hit.segment, hit.t)
    }
    if (!next) return
    this.applyContours(next)
    canvas.fire("object:modified", { target: this } as any)
  }

  // static async fromObject<T extends TOptions<SerializedPathProps>>(object: T): Promise<Path> {
  //   const path = await this._fromObject<Path>(object, { extraParam: 'path'});
  //   // if (path.mask) {
  //   //   const pathImage = await getPathMask(path)
  //   //   console.log(`<img src="${pathImage!.toDataURL()}" />`)
  //   //   // console.log(`<img src="${path.mask?.getSrc()}" />`)
  //   //   // this.drawMaskOnCache()
  //   // }
  //   return path
  // }

  // override render(ctx: CanvasRenderingContext2D, options?: any): void {
    
  //   if (this.isNotVisible()) {
  //     return;
  //   }
  //   if (this.canvas && this.canvas.skipOffscreen && !this.group && !this.isOnScreen()) {
  //     return;
  //   }
  //   ctx.save();
  //   this._setupCompositeOperation(ctx);
  //   this.drawSelectionBackground(ctx);
  //   this.transform(ctx);
  //   this._setOpacity(ctx);
  //   this._setShadow(ctx);
  //   if (this.shouldCache()) {
  //     this.renderCache(options);
  //     (this as any).drawCacheOnCanvas(ctx);
  //   } else {
  //     this._removeCacheCanvas();
  //     this.drawObject(ctx);
  //     this.dirty = false;
  //   }
  //   ctx.restore();
  // }

  // override renderCache(options?: any): void {
  //   options = options || {};
  //   if (!this._cacheCanvas || !this._cacheContext) {
  //     this._createCacheCanvas();
  //   }
  //   if (this.isCacheDirty() && this._cacheContext) {
  //     this.drawObject(this._cacheContext, options?.forClipping);
  //     this.dirty = false;
  //   }
  // }

//  static drawMaskOnCache(ctx: CanvasRenderingContext2D, image: Image) {
//     const mask = this.mask;
//     if (!mask) return
//     ctx.save();
//     ctx.globalCompositeOperation = 'destination-in';
//     mask.transform(ctx);
//     ctx.scale(1 / mask.zoomX!, 1 / mask.zoomY!);
//     ctx.drawImage(image._cacheCanvas!, -mask.cacheTranslationX!, -mask.cacheTranslationY!);
//     // ctx.globalCompositeOperation = 'source-in';
//     ctx.restore();
//   }

  // _drawMask(ctx: CanvasRenderingContext2D) {
  //   const mask = this.mask;
  //   if (!mask) return
  //   mask.canvas = this.canvas;
  //   mask.shouldCache();
  //   mask._transformDone = true;
  //   mask.renderCache({ forMasking: true });
  //   this.drawMaskOnCache(ctx);
  // }

  // override drawObject(ctx: CanvasRenderingContext2D, forClipping?: boolean): void {
  //   const originalFill = this.fill,
  //     originalStroke = this.stroke;
  //   if (forClipping) {
  //     this.fill = 'black';
  //     this.stroke = '';
  //     this._setClippingProperties(ctx);
  //   } 
  //   else {
  //     this._renderBackground(ctx);
  //   }
  //   this._render(ctx);
  //   this._drawClipPath(ctx, this.clipPath);
  //   // this._drawMask(ctx);
  //   this.fill = originalFill;
  //   this.stroke = originalStroke;
  // }

  // _setMaskingProperties(ctx: CanvasRenderingContext2D) {
  //   ctx.strokeStyle = (new Color(this.stroke as string)).toMaskWhite();
  //   ctx.fillStyle = (new Color(this.fill as string)).toMaskWhite();
  // }

  // override toObject(propertiesToInclude?: any[] | undefined): any {
  //   const object = super.toObject(propertiesToInclude)
  //   if (this.mask) {
  //     object.mask = this.mask.toObject(propertiesToInclude)
  //   }
  //   return object
  // }
  
}

/** Drag an outline anchor (its handles travel with it) or a curve handle. */
const moveEditPoint = (ref: PointRef) => (_e: TPointerEvent, transform: Transform, x: number, y: number) => {
  const shape = transform.target as Path
  const current = shape.getEditPoint(ref)
  if (!shape.isEditingPoints || !current) return false
  // The pointer arrives in the shape's parent plane
  const local = new Point(x, y).transform(util.invertTransform(shape.calcOwnMatrix()))
  const target = { x: local.x + shape.pathOffset.x, y: local.y + shape.pathOffset.y }
  const contours = shape.contours
  const contour = contours[ref.contour]
  if (ref.kind === "anchor") {
    const dx = target.x - current.x, dy = target.y - current.y
    const n = contour.anchors.length
    const shift = (point: XY) => ({ x: point.x + dx, y: point.y + dy })
    // Incoming segment (ends here) and outgoing segment (starts here)
    const incoming = contour.closed || ref.anchor > 0 ? contour.segments[(ref.anchor - 1 + n) % n] : undefined
    const outgoing = contour.segments[ref.anchor]
    if (incoming?.c2) incoming.c2 = shift(incoming.c2)
    if (outgoing?.c1) outgoing.c1 = shift(outgoing.c1)
    contour.anchors[ref.anchor] = target
  } else {
    contour.segments[ref.segment][ref.which] = target
  }
  shape.applyContours(contours, false)
  return true
}

/** Curve handle: small diamond tied to its anchor by a thin line. */
const renderHandle = (ref: Extract<PointRef, { kind: "handle" }>) => (
  ctx: CanvasRenderingContext2D,
  left: number,
  top: number,
  _styleOverride: unknown,
  fabricObject: FabricObject,
) => {
  const shape = fabricObject as Path
  const contour = shape.contours[ref.contour]
  if (!contour) return
  const anchorPoint = ref.which === "c1" ? contour.anchors[ref.segment] : segmentEnd(contour, ref.segment)
  const anchor = shape.outlineToViewport(anchorPoint)
  const size = 4
  ctx.save()
  ctx.strokeStyle = "#3b82f6"
  ctx.lineWidth = 1
  ctx.beginPath()
  ctx.moveTo(anchor.x, anchor.y)
  ctx.lineTo(left, top)
  ctx.stroke()
  ctx.fillStyle = "#ffffff"
  ctx.lineWidth = 2
  ctx.beginPath()
  ctx.moveTo(left, top - size)
  ctx.lineTo(left + size, top)
  ctx.lineTo(left, top + size)
  ctx.lineTo(left - size, top)
  ctx.closePath()
  ctx.fill()
  ctx.stroke()
  ctx.restore()
}

// Stacked fill / stroke / shadow layers from the sidebar's + buttons
withPaintLayers(Path)

classRegistry.setClass(Path)
classRegistry.setSVGClass(Path)