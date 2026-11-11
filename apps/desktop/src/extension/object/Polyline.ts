import { TControlSet } from '@/types/fabric'
import { polygonPositionHandler, anchorWrapper, actionHandler, renderCornerControl, lineDimensionControl, pointerToPolygonPoint } from '@/app/fabricControls'
import type {  Group , Canvas , StaticCanvas , ActiveSelection, TSVGReviver, TPointerEvent, TPointerEventInfo, Transform } from 'fabric'
import { Object as FabricObject, Point, TransformActionHandler, Control, Polyline as OriginPolyline, classRegistry, XY, util, CanvasEvents, config } from 'fabric'
import { ElementNames, LinePoint } from '@/types/elements'
import { check } from '@/utils/check'
import {
  addElbowEndBend, bezierAnchors, elbowAxes, elbowPath, elbowRoute, foldElbow, insertBezierPoint, insertPolylinePoint, isBezierAnchor,
  isValidBezierLength, nearestOnBezier, nearestOnPolyline, removeBezierAnchor, removePolylinePoint, smoothPolyline,
  type ElbowCommand,
} from '@/utils/bezier'
import { withPaintLayers } from '@/extension/effects/paintLayers'

/**
 * `straight`: points are vertices joined by segments.
 * `bezier`: `[anchor, handle, handle, anchor, …]`.
 * `elbow`: vertices of alternating horizontal / vertical runs, drawn with rounded corners.
 */
export type LineCurveType = 'straight' | 'bezier' | 'elbow'

/** Screen px within which a double-click counts as "on" an anchor / the stroke. */
const ANCHOR_HIT_RADIUS = 8
const STROKE_HIT_MARGIN = 6
/** Corner radius of elbowed lines (object units; shrinks to fit short runs). */
const ELBOW_RADIUS = 24
/**
 * Elbow runs shorter than this on screen hide their drag pill. Same rule as
 * the transformer's edge pills: hidden below twice the pill length (2 × 28).
 */
const ELBOW_PILL_MIN_RUN = 56
/** Length of the stub kept at a line end when dragging its run adds a bend. */
const ELBOW_END_STUB = 40
/** Screen px within which a dragged run snaps in line with a parallel run (removing a bend). */
const ELBOW_SNAP = 6

const parseCurveType = (value: unknown, pointCount: number): LineCurveType => {
  if (value === 'bezier' && isValidBezierLength(pointCount)) return 'bezier'
  if (value === 'elbow' && pointCount >= 3) return 'elbow'
  return 'straight'
}


type VerticalLineCoords = {
  x: number
  y1: number
  y2: number
}

type HorizontalLineCoords = {
  y: number
  x1: number
  x2: number
}

type IgnoreObjTypes<T = keyof FabricObject> = {
  key: T
  value: any
}[]

type ACoordsAppendCenter = NonNullable<FabricObject['aCoords']> & {
  c: Point
}

const Keys = <T extends object>(obj: T): (keyof T)[] => {
  return Object.keys(obj) as (keyof T)[]
}


export class Polyline extends OriginPolyline {
  private canvasEvents
  private pointSize = 10
  private aligningLineMargin = 10
  private aligningLineWidth = 1
  private aligningLineColor = '#F68066'

  private verticalLines: VerticalLineCoords[] = []
  private horizontalLines: HorizontalLineCoords[] = []
  private ignoreObjTypes: IgnoreObjTypes = []
  private pickObjTypes: IgnoreObjTypes = []

  public startStyle: LinePoint
  public endStyle: LinePoint
  public curveType: LineCurveType

  static cacheProperties = [...OriginPolyline.cacheProperties, 'curveType']

  constructor(points?: XY[], options?: any) {
    super(points, options)
    this.startStyle = options?.startStyle
    this.endStyle = options?.endStyle
    this.curveType = parseCurveType(options?.curveType, this.points.length)
    const mouseUp = () => {
      if (this.horizontalLines.length || this.verticalLines.length) {
        this.clearGuideline()
        this.clearStretLine()
      }
    }

    this.canvasEvents = {'mouseup': mouseUp, 'mousedblclick': this.onDoubleClick, 'modified': this.onModified}
    this.on(this.canvasEvents)
    this.initControls()
  }

  public pointMoving(pointIndex: number, point: Point): Point {
    if (!this.canvas?.contextTop) return point
    // if (pointIndex === 0) {
    //   console.log('pointIndex:', pointIndex, 'point:', point, this.points[0], this.pathOffset)
    // }
    
    
    this.clearStretLine()
    if (!this.canvas) return point
    const transform = this.canvas._currentTransform
    if (!transform) return point

    const activeObjects = this.canvas.getActiveObjects()

    const canvasObjects: FabricObject[] = []
    const add = (group: Group | Canvas | StaticCanvas | ActiveSelection) => {
      const objects = group.getObjects().filter((obj) => {
        if (this.ignoreObjTypes.length) {
          return !this.ignoreObjTypes.some((item) => obj.get(item.key) === item.value)
        }
        if (this.pickObjTypes.length) {
          return this.pickObjTypes.some((item) => obj.get(item.key) === item.value)
        }
        // Exclude self and elements in active selection
        if (activeObjects.includes(obj)) {
          return false
        }
        // Exclude hidden elements
        if (!obj.visible) {
          return false
        }
        // If element is a group, add its children and exclude the group itself
        if (check.isActiveSelection(obj)) {
          add(obj)
          return false
        }
        // If element is a group, add its children and exclude the group itself
        if (check.isCollection(obj) && this.group && obj === this.group) {
          add(obj)
          return false
        }
        return true
      })
      canvasObjects.push(...objects as FabricObject[])
    }
    const parent = this.group ? this.group : this.canvas
    if (check.isNativeGroup(parent)) {
      canvasObjects.push(parent)
    }
    add(parent)
    return this.traversAllObjects(pointIndex, point, canvasObjects)
  }

  private clearStretLine() {
    this.verticalLines.length = this.horizontalLines.length = 0
  }

  public isBezier() {
    return this.curveType === 'bezier'
  }

  public isElbow() {
    return this.curveType === 'elbow'
  }

  /**
   * Elbowed line: round handles on the two ends and a pill in the middle of
   * every run that slides the run sideways, keeping all corners square.
   */
  private initElbowControls() {
    const controls: TControlSet = {}
    const lastIndex = this.points.length - 1
    // Run directions never change while dragging, so capture them once
    const axes = elbowAxes(this.points)
    for (const index of [0, lastIndex]) {
      controls[index] = new Control({
        positionHandler: polygonPositionHandler,
        actionHandler: anchorWrapper(index === 0 ? lastIndex : 0, moveElbowEndpoint(index, axes)) as TransformActionHandler,
        actionName: 'modifyPolyline',
        pointIndex: index,
        render: renderCornerControl,
      })
    }
    axes.forEach((horizontal, run) => {
      controls[`run${run}`] = new Control({
        positionHandler: (_dim, _matrix, fabricObject) => {
          const line = fabricObject as Polyline
          const from = line.pointToViewport(run), to = line.pointToViewport(run + 1)
          return new Point((from.x + to.x) / 2, (from.y + to.y) / 2)
        },
        // Run drags never move the line's start (end runs get a new bend instead)
        actionHandler: anchorWrapper(0, moveElbowRun(run, horizontal)) as TransformActionHandler,
        cursorStyle: horizontal ? 'ns-resize' : 'ew-resize',
        actionName: 'modifyPolyline',
        sizeX: horizontal ? 28 : 12,
        sizeY: horizontal ? 12 : 28,
        render: renderElbowPill(run),
      })
      // A hidden pill (run too short) must not steal drags from the end handles
      const runControl = controls[`run${run}`]
      const shouldActivate = runControl.shouldActivate.bind(runControl)
      runControl.shouldActivate = (key, fabricObject, pointer, corners) =>
        isElbowRunVisible(fabricObject as Polyline, run) && shouldActivate(key, fabricObject, pointer, corners)
    })
    this.controls = controls
  }

  public initControls() {
    if (this.isElbow()) {
      this.initElbowControls()
      return
    }
    const controls: TControlSet = {}
    const bezier = this.isBezier()
    const lastIndex = this.points.length - 1
    this.points.forEach((point, index) => {
      const isHandle = bezier && !isBezierAnchor(index)
      // Points this control moves; the wrapper keeps some other point fixed on screen
      const moving = bezier && !isHandle ? [index - 1, index, index + 1] : [index]
      const fixedIndex = bezier
        ? (moving.includes(0) ? lastIndex : 0)
        : (index > 0 ? index - 1 : lastIndex)
      controls[index] = new Control({
        positionHandler: polygonPositionHandler,
        actionHandler: anchorWrapper(fixedIndex, bezier && !isHandle ? moveBezierAnchor : actionHandler) as TransformActionHandler,
        actionName: 'modifyPolyline',
        pointIndex: index,
        // Same white/blue anchor as every other element's transformer corners
        render: isHandle ? renderBezierHandle : renderCornerControl,
      })
    })
    // Dimension badge: `length ∠ angle` only makes sense for a single straight
    // segment — a polyline / curve has a different angle at every section.
    if (!bezier && this.points.length === 2) {
      controls.size = lineDimensionControl()
    }
    this.controls = controls
  }

  /** Point `index` in viewport (screen) coordinates. */
  public pointToViewport(index: number): Point {
    const point = this.points[index]
    const vpt = this.canvas?.viewportTransform ?? [1, 0, 0, 1, 0, 0]
    return new Point(point.x - this.pathOffset.x, point.y - this.pathOffset.y)
      .transform(util.multiplyTransformMatrices(vpt, this.calcTransformMatrix()))
  }

  /**
   * Double-click on the stroke adds a point there (a Bezier segment is split
   * without changing its shape); double-click on an interior anchor removes it.
   */
  private onDoubleClick = (opt: TPointerEventInfo) => {
    const canvas = this.canvas as Canvas | undefined
    // Elbowed lines are reshaped by dragging their runs instead
    if (!canvas || this.points.length < 2 || !opt?.e || this.isElbow()) return
    const pointer = canvas.getViewportPoint(opt.e)
    const bezier = this.isBezier()
    const screenPoints = this.points.map((_, index) => this.pointToViewport(index))

    const anchorIndex = screenPoints.findIndex((point, index) =>
      (!bezier || isBezierAnchor(index)) && point.distanceFrom(pointer) <= ANCHOR_HIT_RADIUS)

    let nextPoints: XY[] | null = null
    if (anchorIndex !== -1) {
      nextPoints = bezier ? removeBezierAnchor(this.points, anchorIndex) : removePolylinePoint(this.points, anchorIndex)
    } else {
      const hit = bezier ? nearestOnBezier(screenPoints, pointer) : nearestOnPolyline(screenPoints, pointer)
      const { x: scaleX, y: scaleY } = this.getObjectScaling()
      const strokeRadius = (this.strokeWidth * Math.max(Math.abs(scaleX), Math.abs(scaleY)) * canvas.getZoom()) / 2
      if (!hit || hit.distance > strokeRadius + STROKE_HIT_MARGIN) return
      nextPoints = bezier
        ? insertBezierPoint(this.points, hit.segment, hit.t)
        : insertPolylinePoint(this.points, hit.segment, hit.t)
    }
    if (!nextPoints) return

    this.applyPoints(nextPoints)
    canvas.fire('object:modified', { target: this } as any)
  }

  /** After an elbow drag, merge runs that ended up in line (that is how a bend is removed). */
  private onModified = () => {
    if (!this.isElbow()) return
    const folded = foldElbow(this.points)
    if (folded.length !== this.points.length) this.applyPoints(folded)
  }

  /**
   * Replace the point list, refit the bounding box and rebuild the controls
   * while keeping the line exactly where it is on the page. Every caller
   * keeps the first point, so it is the reference for the position.
   */
  private applyPoints(points: XY[]) {
    const first = this.points[0]
    const before = new Point(first.x - this.pathOffset.x, first.y - this.pathOffset.y).transform(this.calcOwnMatrix())
    this.points = points.map(({ x, y }) => new Point(x, y))
    this.setDimensions()
    const next = this.points[0]
    const after = new Point(next.x - this.pathOffset.x, next.y - this.pathOffset.y).transform(this.calcOwnMatrix())
    this.set({ left: this.left + before.x - after.x, top: this.top + before.y - after.y })
    this.initControls()
    this.setCoords()
    this.dirty = true
    this.canvas?.requestRenderAll()
  }

  /**
   * Switch between straight segments, a smooth Bezier curve and an elbowed
   * route through the same anchors (leaving Bezier drops the handles, leaving
   * elbowed keeps its corners as vertices).
   */
  public setCurveType(type: LineCurveType) {
    if (type === this.curveType) return
    const anchors = this.isBezier() ? bezierAnchors(this.points) : this.points
    const points = type === 'bezier' ? smoothPolyline(anchors)
      : type === 'elbow' ? elbowRoute(anchors)
      : anchors
    this.curveType = type
    // Fabric's default (miter) would square off the rounded elbow corners
    if (type === 'elbow') this.set({ strokeLineJoin: 'round', strokeLineCap: 'round' })
    this.applyPoints(points)
  }

  /** Rounded-corner path of an elbowed line, relative to the object centre. */
  private getElbowCommands(): ElbowCommand[] {
    const { x, y } = this.pathOffset
    return elbowPath(this.points.map((point) => ({ x: point.x - x, y: point.y - y })), ELBOW_RADIUS, this.strokeLineJoin)
  }

  private traversAllObjects(pointIndex: number, point: Point, canvasObjects: FabricObject[]): Point {
    const objCoordsByMovingDistance = this.getObjDraggingObjCoords() // { tl, tr, bl, br, c }
    const snapXPoints: Set<number> = new Set()
    const snapYPoints: Set<number> = new Set()

    for (let i = canvasObjects.length; i--;) {
      const objCoords = {
        ...this.__getCoords(canvasObjects[i]),
        c: canvasObjects[i].getCenterPoint(),
      } as ACoordsAppendCenter
      // const y = objCoords.tl.y, x1 = objCoords.tl.x, x2 = objCoords.tr.x
      // const x = objCoords.tl.x, y1 = objCoords.tl.y, y2 = objCoords.bl.y
      // this.horizontalLines.push({ y, x1, x2 })
      // this.verticalLines.push({ x, y1, y2 })
      const { objHeight, objWidth } = this.getObjMaxWidthHeightByCoords(objCoords)
      Keys(objCoordsByMovingDistance).forEach((activeObjPoint) => {
        const newCoords = canvasObjects[i].angle !== 0 ? this.omitCoords(objCoords, 'horizontal') : objCoords

        function calcHorizontalLineCoords(
          objPoint: keyof ACoordsAppendCenter,
          activeObjCoords: ACoordsAppendCenter,
        ) {
          let x1: number, x2: number
          if (objPoint === 'c') {
            x1 = Math.min(objCoords.c.x - objWidth / 2, activeObjCoords[activeObjPoint].x)
            x2 = Math.max(objCoords.c.x + objWidth / 2, activeObjCoords[activeObjPoint].x)
          } else {
            x1 = Math.min(objCoords[objPoint].x, activeObjCoords[activeObjPoint].x)
            x2 = Math.max(objCoords[objPoint].x, activeObjCoords[activeObjPoint].x)
          }
          return { x1, x2 }
        }

        Keys(newCoords).forEach((objPoint) => {
          if (this.isInRange(objCoordsByMovingDistance[activeObjPoint].y, objCoords[objPoint].y)) {
            const y = objCoords[objPoint].y

            const offset = objCoordsByMovingDistance[activeObjPoint].y - y
            snapYPoints.add(objCoordsByMovingDistance.c.y - offset)

            const aCoords = this.__getCoords(this)
            const { x1, x2 } = calcHorizontalLineCoords(objPoint, {
              ...aCoords,
              c: this.calcCenterPointByACoords(aCoords),
            } as ACoordsAppendCenter)
            this.horizontalLines.push({ y, x1, x2 })
          }
        })
      })

      Keys(objCoordsByMovingDistance).forEach((activeObjPoint) => {
        const newCoords = canvasObjects[i].angle !== 0 ? this.omitCoords(objCoords, 'vertical') : objCoords
        function calcVerticalLineCoords(
          objPoint: keyof ACoordsAppendCenter,
          activeObjCoords: ACoordsAppendCenter,
        ) {
          let y1: number, y2: number
          if (objPoint === 'c') {
            y1 = Math.min(newCoords.c.y - objHeight / 2, activeObjCoords[activeObjPoint].y)
            y2 = Math.max(newCoords.c.y + objHeight / 2, activeObjCoords[activeObjPoint].y)
          } else {
            y1 = Math.min(objCoords[objPoint].y, activeObjCoords[activeObjPoint].y)
            y2 = Math.max(objCoords[objPoint].y, activeObjCoords[activeObjPoint].y)
          }
          return { y1, y2 }
        }

        Keys(newCoords).forEach((objPoint) => {
          if (this.isInRange(objCoordsByMovingDistance[activeObjPoint].x, objCoords[objPoint].x)) {
            const x = objCoords[objPoint].x

            const offset = objCoordsByMovingDistance[activeObjPoint].x - x
            snapXPoints.add(objCoordsByMovingDistance.c.x - offset)

            const aCoords = this.__getCoords(this)
            const { y1, y2 } = calcVerticalLineCoords(objPoint, {
              ...aCoords,
              c: this.calcCenterPointByACoords(aCoords),
            } as ACoordsAppendCenter)
            this.verticalLines.push({ x, y1, y2 })
          }
        })
      })
    }
    // this.points[pointIndex] = point
    return this.snap({
      point,
      snapXPoints,
      snapYPoints,
    })
  }

  private getObjDraggingObjCoords(): ACoordsAppendCenter {
    const coords = this.__getCoords(this)
    const centerPoint = this.calcCenterPointByACoords(coords).subtract(this.getCenterPoint())
    const newCoords = Keys(coords).map((key) => coords[key].subtract(centerPoint))
    return {
      tl: newCoords[0],
      tr: newCoords[1],
      br: newCoords[2],
      bl: newCoords[3],
      c: this.getCenterPoint(),
    }
  }

  private getObjMaxWidthHeightByCoords(coords: ACoordsAppendCenter) {
    const { c, tl, tr } = coords
    const objHeight = Math.max(Math.abs(c.y - tl.y), Math.abs(c.y - tr.y)) * 2
    const objWidth = Math.max(Math.abs(c.x - tl.x), Math.abs(c.x - tr.x)) * 2
    return { objHeight, objWidth }
  }

  private omitCoords(objCoords: ACoordsAppendCenter, type: 'vertical' | 'horizontal') {
    const newCoords = objCoords
    const axis = type === 'vertical' ? 'x' : 'y'
    Keys(objCoords).forEach((key) => {
      if (objCoords[key][axis] < newCoords.tl[axis]) {
        newCoords[key] = objCoords[key]
      }
      if (objCoords[key][axis] > newCoords.tl[axis]) {
        newCoords[key] = objCoords[key]
      }
    })
    return newCoords
  }

  /**
   * Check if value1 and value2 are within the specified range, used for alignment line calculation
   */
  private isInRange(value1: number, value2: number) {
    if (!this.canvas) return false
    return Math.abs(Math.round(value1) - Math.round(value2)) <= this.aligningLineMargin / this.canvas.getZoom()
  }

  private __getCoords(obj: FabricObject) {
    const [tl, tr, br, bl] = obj.getCoords()
    return { tl, tr, br, bl }
  }

  /**
   * fabric.Object.getCenterPoint will return the center point of the object calc by mouse moving & dragging distance.
   * calcCenterPointByACoords will return real center point of the object position.
   */
  private calcCenterPointByACoords(coords: NonNullable<FabricObject['aCoords']>): Point {
    return new Point((coords.tl.x + coords.br.x) / 2, (coords.tl.y + coords.br.y) / 2)
  }

   /**
   * Auto snap object
   */
  private snap({
    point,
    snapXPoints,
    snapYPoints,
  }: {
    /** Active object coordinates */
    point: Point
    /** Horizontal snap point list */
    snapXPoints: Set<number>
    /** Vertical snap point list */
    snapYPoints: Set<number>
  }) {
    if (snapXPoints.size === 0 && snapYPoints.size === 0) return point

    // Get nearest snap point
    const sortPoints = (list: Set<number>, originPoint: number): number => {
      if (list.size === 0) {
        return originPoint
      }

      const sortedList = [...list].sort(
        (a, b) => Math.abs(originPoint - a) - Math.abs(originPoint - b),
      )

      return sortedList[0]
    }
    const snapPoint = new Point(sortPoints(snapXPoints, point.x), sortPoints(snapYPoints, point.y))
    //   new Point(
    //     sortPoints(snapXPoints, point.x),
    //     sortPoints(snapYPoints, point.y),
    //   ),
    return snapPoint
    // auto snap nearest object, record all the snap points, and then find the nearest one
    // this.setXY(
    //   new Point(
    //     sortPoints(snapXPoints, point.x),
    //     sortPoints(snapYPoints, point.y),
    //   ),
    //   'center',
    //   'center',
    // )
  }

  public setLineMode(value: LinePoint, mode: 'start' | 'end') {
    if (mode === 'start') {
      this.startStyle = value
    }
    if (mode === 'end') {
      this.endStyle = value
    }
  }

  _render(ctx: CanvasRenderingContext2D) {
    if (this.isElbow()) {
      ctx.beginPath()
      for (const command of this.getElbowCommands()) {
        if (command.type === 'Q') ctx.quadraticCurveTo(command.control.x, command.control.y, command.to.x, command.to.y)
        else if (command.type === 'M') ctx.moveTo(command.to.x, command.to.y)
        else ctx.lineTo(command.to.x, command.to.y)
      }
      this._renderPaintInOrder(ctx)
      return
    }
    if (!this.isBezier() || !isValidBezierLength(this.points.length)) {
      super._render(ctx)
      return
    }
    const { x, y } = this.pathOffset
    const points = this.points
    ctx.beginPath()
    ctx.moveTo(points[0].x - x, points[0].y - y)
    for (let i = 1; i + 2 < points.length; i += 3) {
      ctx.bezierCurveTo(
        points[i].x - x, points[i].y - y,
        points[i + 1].x - x, points[i + 1].y - y,
        points[i + 2].x - x, points[i + 2].y - y,
      )
    }
    this._renderPaintInOrder(ctx)
    // this.clearGuideline()
    // this.renderStartStyle(ctx)
    // this.renderEndStyle(ctx)
    // this.drawGuideLines()
  }

  renderStartStyle(ctx: CanvasRenderingContext2D) {
    if (!this.startStyle) return
    const firstPoint = this.points[0]
    const lastPoint = this.points[this.points.length - 1]
    const xDiff = firstPoint.x - lastPoint.x;
    const yDiff = firstPoint.y - lastPoint.y;
    const angle = Math.atan2(yDiff, xDiff);
    this.renderPointStyle(ctx, xDiff, yDiff, angle, this.startStyle)
  }

  renderEndStyle(ctx: CanvasRenderingContext2D) {
    if (!this.endStyle) return
    const firstPoint = this.points[this.points.length - 2]
    const lastPoint = this.points[this.points.length - 1]
    const xDiff = lastPoint.x - firstPoint.x;
    const yDiff = lastPoint.y - firstPoint.y;
    const angle = Math.atan2(yDiff, xDiff);
    this.renderPointStyle(ctx, xDiff, yDiff, angle, this.endStyle)
  }

  renderPointStyle(ctx: CanvasRenderingContext2D, xDiff: number, yDiff: number, angle: number, style: LinePoint) {
    ctx.save();
    ctx.translate(xDiff / 2, yDiff / 2);
    ctx.rotate(angle);
    ctx.beginPath();
    if (style === 'arrow') {
      ctx.moveTo(this.pointSize, 0);
      ctx.lineTo(-this.pointSize, this.pointSize);
      ctx.lineTo(-this.pointSize, -this.pointSize);
    }
    else {
      ctx.arc(0, 0, this.pointSize, 0, 2 * Math.PI)
    }
    ctx.closePath();
    ctx.fillStyle = this.stroke as string;
    ctx.fill();
    ctx.restore();
  }

  private drawVerticalLine(coords: VerticalLineCoords, movingCoords: ACoordsAppendCenter) {
    // if (!Object.values(movingCoords).some((coord) => Math.abs(coord.x - coords.x) < 0.0001)) return
    this.drawLine(
      coords.x,
      Math.min(coords.y1, coords.y2),
      coords.x,
      Math.max(coords.y1, coords.y2),
    )
  }

  private drawSign(x: number, y: number) {
    if (!this.canvas) return
    const ctx = this.canvas.getTopContext()

    ctx.strokeStyle = this.aligningLineColor
    ctx.beginPath()

    const size = 3
    ctx.moveTo(x - size, y - size)
    ctx.lineTo(x + size, y + size)
    ctx.moveTo(x + size, y - size)
    ctx.lineTo(x - size, y + size)
    ctx.stroke()
  }

  private drawLine(x1: number, y1: number, x2: number, y2: number) {
    if (!this.canvas) return
    const ctx = this.canvas.getTopContext()
    const point1 = util.transformPoint(new Point(x1, y1), this.canvas.viewportTransform)
    const point2 = util.transformPoint(new Point(x2, y2), this.canvas.viewportTransform)

    // use origin canvas api to draw guideline
    ctx.save()
    ctx.lineWidth = this.aligningLineWidth
    ctx.strokeStyle = this.aligningLineColor
    ctx.beginPath()

    ctx.moveTo(point1.x, point1.y)
    ctx.lineTo(point2.x, point2.y)

    ctx.stroke()

    this.drawSign(point1.x, point1.y)
    this.drawSign(point2.x, point2.y)

    ctx.restore()

    this.dirty = true
  }

  private drawHorizontalLine(coords: HorizontalLineCoords, movingCoords: ACoordsAppendCenter) {
    // if (!Object.values(movingCoords).some((coord) => Math.abs(coord.y - coords.y) < 0.0001)) return
    this.drawLine(
      Math.min(coords.x1, coords.x2),
      coords.y,
      Math.max(coords.x1, coords.x2),
      coords.y,
    )
  }

  private drawGuideLines() {
    if (!this.canvas) return

    const movingCoords = this.getObjDraggingObjCoords()
    if (this.verticalLines.length) {
      for (let i = this.verticalLines.length; i--;) {
        this.drawVerticalLine(this.verticalLines[i], movingCoords)
      }
    }
    if (this.horizontalLines.length) {
      for (let i = this.horizontalLines.length; i--;) {
        this.drawHorizontalLine(this.horizontalLines[i], movingCoords)
      }
    }
    
    this.canvas.calcOffset()
  }

  private clearGuideline() {
    if (!this.canvas) return
    this.dirty = false
    if (!this.canvas.contextTop) return
    this.canvas.clearContext(this.canvas.getTopContext())
  }

  public toSVG(reviver?: TSVGReviver | undefined): string {
    return super.toSVG(reviver)
  }

  _toSVG() {
    const digits = config.NUM_FRACTION_DIGITS
    if (this.isElbow()) {
      const at = (point: XY) => `${util.toFixed(point.x, digits)} ${util.toFixed(point.y, digits)}`
      const d = this.getElbowCommands()
        .map((command) => command.type === 'Q'
          ? `Q ${at(command.control)} ${at(command.to)}`
          : `${command.type} ${at(command.to)}`)
        .join(' ')
      return ['<path ', 'COMMON_PARTS', `d="${d}" />\n`]
    }
    if (!this.isBezier() || !isValidBezierLength(this.points.length)) return super._toSVG()
    const { x, y } = this.pathOffset
    const coord = (point: XY) => `${util.toFixed(point.x - x, digits)} ${util.toFixed(point.y - y, digits)}`
    const commands = [`M ${coord(this.points[0])}`]
    for (let i = 1; i + 2 < this.points.length; i += 3) {
      commands.push(`C ${coord(this.points[i])} ${coord(this.points[i + 1])} ${coord(this.points[i + 2])}`)
    }
    return ['<path ', 'COMMON_PARTS', `d="${commands.join(' ')}" />\n`]
  }

  public dispose(): void {
    super.dispose()
    this.off(this.canvasEvents)
  }
}

/** Bezier anchor drag: the anchor's two handles travel with it. */
const moveBezierAnchor = (eventData: TPointerEvent, transform: Transform, x: number, y: number) => {
  const line = transform.target as Polyline
  const index = line.__corner ? line.controls[line.__corner]?.pointIndex : undefined
  if (index === undefined || !line.points[index]) return false
  const { x: fromX, y: fromY } = line.points[index]
  const performed = actionHandler(eventData, transform, x, y)
  const dx = line.points[index].x - fromX, dy = line.points[index].y - fromY
  for (const neighbour of [index - 1, index + 1]) {
    const handle = line.points[neighbour]
    if (handle) line.points[neighbour] = new Point(handle.x + dx, handle.y + dy)
  }
  return performed
}

/** Elbow end drag: the neighbouring corner follows so the end run stays horizontal / vertical. */
const moveElbowEndpoint = (index: number, axes: boolean[]) =>
  (_eventData: TPointerEvent, transform: Transform, x: number, y: number) => {
    const line = transform.target as Polyline
    const neighbour = index === 0 ? 1 : index - 1
    if (!line.points[index] || !line.points[neighbour]) return false
    const point = pointerToPolygonPoint(transform, x, y)
    const horizontal = axes[index === 0 ? 0 : index - 1]
    const corner = line.points[neighbour]
    line.points[index] = point
    line.points[neighbour] = horizontal ? new Point(corner.x, point.y) : new Point(point.x, corner.y)
    return true
  }

/**
 * Elbow run drag: slides the whole run across its direction. Dragging a run
 * that touches a line end first adds a bend there, so the end stays put
 * (like Canva). A run lined up with a parallel run snaps to it; the bend
 * between them is then removed on release (see `onModified`).
 */
const moveElbowRun = (run: number, horizontal: boolean) => {
  // Which run this drag moves; a new bend shifts it, so track it per drag
  let drag: { transform: Transform; run: number } | null = null
  return (_eventData: TPointerEvent, transform: Transform, x: number, y: number) => {
    const line = transform.target as Polyline
    if (drag?.transform !== transform) {
      drag = { transform, run }
      const touchesEnd = run === 0 || run === line.points.length - 2
      if (touchesEnd && line.points.length >= 3) {
        const bent = addElbowEndBend(line.points, run, ELBOW_END_STUB)
        line.points = bent.points.map(({ x, y }) => new Point(x, y))
        drag.run = bent.run
        line.initControls()
      }
    }
    const active = drag.run
    if (!line.points[active] || !line.points[active + 1]) return false

    const pointer = pointerToPolygonPoint(transform, x, y)
    const axis = horizontal ? 'y' : 'x'
    let value = pointer[axis]
    // Snap in line with the nearest parallel run on either side
    const scaling = line.getObjectScaling()
    const zoom = line.canvas?.getZoom() ?? 1
    const threshold = ELBOW_SNAP / (zoom * Math.abs(horizontal ? scaling.y : scaling.x) || 1)
    for (const parallel of [active - 2, active + 2]) {
      const other = line.points[parallel + (parallel < active ? 0 : 1)]
      if (other && Math.abs(other[axis] - value) <= threshold) {
        value = other[axis]
        break
      }
    }
    for (const index of [active, active + 1]) {
      const point = line.points[index]
      line.points[index] = horizontal ? new Point(point.x, value) : new Point(value, point.y)
    }
    return true
  }
}

const isElbowRunVisible = (line: Polyline, run: number) =>
  !!line.points[run + 1] && line.pointToViewport(run).distanceFrom(line.pointToViewport(run + 1)) >= ELBOW_PILL_MIN_RUN

/** Elbow run handle: white pill along the run, like the corner handles' style. */
const renderElbowPill = (run: number) => (
  ctx: CanvasRenderingContext2D,
  left: number,
  top: number,
  _styleOverride: unknown,
  fabricObject: FabricObject,
) => {
  const line = fabricObject as Polyline
  if (!isElbowRunVisible(line, run)) return
  const from = line.pointToViewport(run), to = line.pointToViewport(run + 1)
  // Follow the run's on-screen direction (the line itself may be rotated)
  const angle = Math.atan2(to.y - from.y, to.x - from.x)
  // Same size as the transformer's edge pills (see renderPillControl)
  const length = 28, thickness = 6
  ctx.save()
  ctx.translate(left, top)
  ctx.rotate(angle)
  ctx.fillStyle = '#ffffff'
  ctx.strokeStyle = '#3b82f6'
  ctx.lineWidth = 2
  ctx.beginPath()
  ctx.roundRect(-length / 2, -thickness / 2, length, thickness, thickness / 2)
  ctx.fill()
  ctx.stroke()
  ctx.restore()
}

/** Bezier control handle: small diamond tied to its anchor by a thin line. */
function renderBezierHandle(
  this: Control,
  ctx: CanvasRenderingContext2D,
  left: number,
  top: number,
  _styleOverride: unknown,
  fabricObject: FabricObject,
) {
  const line = fabricObject as Polyline
  const index = this.pointIndex as number
  const anchor = line.pointToViewport(index % 3 === 1 ? index - 1 : index + 1)
  const size = 4
  ctx.save()
  ctx.strokeStyle = '#3b82f6'
  ctx.lineWidth = 1
  ctx.beginPath()
  ctx.moveTo(anchor.x, anchor.y)
  ctx.lineTo(left, top)
  ctx.stroke()
  ctx.fillStyle = '#ffffff'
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
withPaintLayers(Polyline)

classRegistry.setClass(Polyline)
