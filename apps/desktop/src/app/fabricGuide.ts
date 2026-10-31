import { StaticCanvas, Canvas, ActiveSelection, Object as FabricObject, Group, Point, util } from 'fabric'
import { Disposable } from '@/utils/lifecycle'
import { check } from '@/utils/check'
import { alignLineColor, alignLineWidth } from '@/configs/alignLine'
import useGuideState from '@/hooks/useGuideState'
import type { ReferenceLine } from '@/extension/object/ReferenceLine'
import type { FabricCanvas } from './fabricCanvas'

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

export class FabricGuide extends Disposable {
  private canvasEvents

  private aligningLineMargin = 10
  private aligningLineWidth = alignLineWidth
  private aligningLineColor = alignLineColor

  private verticalLines: VerticalLineCoords[] = []
  private horizontalLines: HorizontalLineCoords[] = []
  private activeObj: FabricObject | undefined
  private ignoreObjTypes: IgnoreObjTypes = []
  private pickObjTypes: IgnoreObjTypes = []
  private dirty = false

  constructor(private readonly canvas: Canvas) {
    super()

    const mouseUp = () => {
      if (this.horizontalLines.length || this.verticalLines.length) {
        this.clearGuideline()
        this.clearStretLine()
      }
    }

    this.canvasEvents = {
      'before:render': this.clearGuideline.bind(this),
      'after:render': this.drawGuideLines.bind(this),
      'object:moving': this.objectMoving.bind(this),
      'mouse:up': mouseUp,
    }

    canvas.on(this.canvasEvents as any)
  }

  private objectMoving({ target }: any) {
    this.clearStretLine()
    if (check.isCircle(target)) {
      return false
    }
    const transform = this.canvas._currentTransform
    if (!transform) return

    this.activeObj = target

    const activeObjects = this.canvas.getActiveObjects()

    const canvasObjects: FabricObject[] = []
    const add = (group: Group | Canvas | StaticCanvas | ActiveSelection) => {
      const objects = group.getObjects().filter((obj) => {
        // Ruler guides are handled separately as single-axis targets
        if (obj.isType('ReferenceLine')) {
          return false
        }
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
        if (!obj.visible) {
          return false
        }
        // If element is a group, add its children and exclude the group itself
        if (check.isActiveSelection(obj)) {
          add(obj)
          return false
        }
        // If element is a group, add its children and exclude the group itself
        if (check.isCollection(obj) && target.group && obj === target.group) {
          add(obj)
          return false
        }
        return true
      })
      canvasObjects.push(...objects as FabricObject[])
    }

    if (check.isActiveSelection(target)) {
      // During an ActiveSelection drag, Fabric temporarily assigns the
      // selection as each object's group. Traversing those groups only sees
      // the selected objects, so there are no external objects to snap to.
      // Traverse the canvas instead; `add` already excludes every selected
      // object from the candidate list.
      add(this.canvas)
    } else {
      const parent = target.group ? target.group : this.canvas
      if (check.isNativeGroup(parent)) {
        canvasObjects.push(parent)
      }
      add(parent)
    }

    this.traversAllObjects(target, canvasObjects)
  }

  private clearStretLine() {
    this.verticalLines.length = this.horizontalLines.length = 0
  }

  private getObjDraggingObjCoords(activeObject: FabricObject): ACoordsAppendCenter {
    const coords = this.getCoords(activeObject)
    const centerPoint = this.calcCenterPointByACoords(coords).subtract(activeObject.getCenterPoint())
    const newCoords = Keys(coords).map((key) => coords[key].subtract(centerPoint))
    return {
      tl: newCoords[0],
      tr: newCoords[1],
      br: newCoords[2],
      bl: newCoords[3],
      c: activeObject.getCenterPoint(),
    }
  }

  private getObjMaxWidthHeightByCoords(coords: ACoordsAppendCenter) {
    const { c, tl, tr } = coords
    const objHeight = Math.max(Math.abs(c.y - tl.y), Math.abs(c.y - tr.y)) * 2
    const objWidth = Math.max(Math.abs(c.x - tl.x), Math.abs(c.x - tr.x)) * 2
    return { objHeight, objWidth }
  }

  // When object is rotated, ignore some coordinates. For example, horizontal guides only take top/bottom edge coordinates (ref: figma)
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
    return (
      Math.abs(Math.round(value1) - Math.round(value2)) <=
      this.aligningLineMargin / this.canvas.getZoom()
    )
  }

  private getCoords(obj: FabricObject) {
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

  private traversAllObjects(activeObject: FabricObject, canvasObjects: FabricObject[]) {
    const objCoordsByMovingDistance = this.getObjDraggingObjCoords(activeObject)
    const snapXPoints: Set<number> = new Set()
    const snapYPoints: Set<number> = new Set()

    for (let i = canvasObjects.length; i--;) {
      const objCoords = {
        ...this.getCoords(canvasObjects[i]),
        c: canvasObjects[i].getCenterPoint(),
      } as ACoordsAppendCenter
      const { objHeight, objWidth } = this.getObjMaxWidthHeightByCoords(objCoords)
      Keys(objCoordsByMovingDistance).forEach((activeObjPoint) => {
        const newCoords =
          canvasObjects[i].angle !== 0 ? this.omitCoords(objCoords, 'horizontal') : objCoords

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

            const aCoords = this.getCoords(activeObject)
            const { x1, x2 } = calcHorizontalLineCoords(objPoint, {
              ...aCoords,
              c: this.calcCenterPointByACoords(aCoords),
            } as ACoordsAppendCenter)
            this.horizontalLines.push({ y, x1, x2 })
          }
        })
      })

      Keys(objCoordsByMovingDistance).forEach((activeObjPoint) => {
        const newCoords =
          canvasObjects[i].angle !== 0 ? this.omitCoords(objCoords, 'vertical') : objCoords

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

            const aCoords = this.getCoords(activeObject)
            const { y1, y2 } = calcVerticalLineCoords(objPoint, {
              ...aCoords,
              c: this.calcCenterPointByACoords(aCoords),
            } as ACoordsAppendCenter)
            this.verticalLines.push({ x, y1, y2 })
          }
        })
      })
    }

    this.collectLineSnaps(objCoordsByMovingDistance, snapXPoints, snapYPoints)

    this.snap({
      activeObject,
      draggingObjCoords: objCoordsByMovingDistance,
      snapXPoints,
      snapYPoints,
    })
  }

  /**
   * Ruler guides, and grid lines while "Snap to Grid" is on, are snap targets
   * along a single axis. Guide snaps draw an alignment line across the moving
   * object; grid snaps don't, since they happen on nearly every move.
   */
  private collectLineSnaps(
    movingCoords: ACoordsAppendCenter,
    snapXPoints: Set<number>,
    snapYPoints: Set<number>,
  ) {
    const { snapToGuides, snapToGrid } = useGuideState()
    const guidesX: number[] = []
    const guidesY: number[] = []
    if (snapToGuides.value) {
      this.canvas.getObjects('ReferenceLine').forEach((obj) => {
        if (!obj.visible || obj === this.activeObj) return
        const guide = obj as ReferenceLine
        if (guide.isHorizontal()) guidesY.push(guide.getPosition())
        else guidesX.push(guide.getPosition())
      })
    }
    const gridStep = snapToGrid.value ? (this.canvas as FabricCanvas).rulerInstance?.getGridStep() : undefined
    if (!guidesX.length && !guidesY.length && !gridStep) return

    const points = Object.values(movingCoords) as Point[]
    const xs = points.map((point) => point.x)
    const ys = points.map((point) => point.y)
    const [minX, maxX, minY, maxY] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)]
    const { c } = movingCoords

    points.forEach((point) => {
      guidesX.forEach((x) => {
        if (!this.isInRange(point.x, x)) return
        snapXPoints.add(c.x - (point.x - x))
        this.verticalLines.push({ x, y1: minY, y2: maxY })
      })
      guidesY.forEach((y) => {
        if (!this.isInRange(point.y, y)) return
        snapYPoints.add(c.y - (point.y - y))
        this.horizontalLines.push({ y, x1: minX, x2: maxX })
      })
      if (gridStep) {
        const gridX = Math.round(point.x / gridStep) * gridStep
        const gridY = Math.round(point.y / gridStep) * gridStep
        if (this.isInRange(point.x, gridX)) snapXPoints.add(c.x - (point.x - gridX))
        if (this.isInRange(point.y, gridY)) snapYPoints.add(c.y - (point.y - gridY))
      }
    })
  }

  /**
   * Auto snap object
   */
  private snap({
    activeObject,
    draggingObjCoords,
    snapXPoints,
    snapYPoints,
  }: {
    /** Current active object */
    activeObject: FabricObject
    /** Active object coordinates */
    draggingObjCoords: ACoordsAppendCenter
    /** Horizontal snap point list */
    snapXPoints: Set<number>
    /** Vertical snap point list */
    snapYPoints: Set<number>
  }) {
    if (snapXPoints.size === 0 && snapYPoints.size === 0) return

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

    // auto snap nearest object, record all the snap points, and then find the nearest one
    activeObject.setXY(
      new Point(
        sortPoints(snapXPoints, draggingObjCoords.c.x),
        sortPoints(snapYPoints, draggingObjCoords.c.y),
      ),
      'center',
      'center',
    )
  }

  private drawSign(x: number, y: number) {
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
    const ctx = this.canvas.getTopContext()
    const point1 = util.transformPoint(new Point(x1, y1), this.canvas.viewportTransform)
    const point2 = util.transformPoint(new Point(x2, y2), this.canvas.viewportTransform)

    // use origin canvas api to draw guideline
    ctx.save()
    
    // Draw main blue line without white border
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

  private drawVerticalLine(coords: VerticalLineCoords, movingCoords: ACoordsAppendCenter) {
    if (!Object.values(movingCoords).some((coord) => Math.abs(coord.x - coords.x) < 0.0001)) return
    this.drawLine(
      coords.x,
      Math.min(coords.y1, coords.y2),
      coords.x,
      Math.max(coords.y1, coords.y2),
    )
  }

  private drawHorizontalLine(coords: HorizontalLineCoords, movingCoords: ACoordsAppendCenter) {
    if (!Object.values(movingCoords).some((coord) => Math.abs(coord.y - coords.y) < 0.0001)) return
    this.drawLine(
      Math.min(coords.x1, coords.x2),
      coords.y,
      Math.max(coords.x1, coords.x2),
      coords.y,
    )
  }

  private drawGuideLines(e: any) {
    if (!e.ctx || (!this.verticalLines.length && !this.horizontalLines.length) || !this.activeObj) {
      return
    }

    const movingCoords = this.getObjDraggingObjCoords(this.activeObj)

    for (let i = this.verticalLines.length; i--;) {
      this.drawVerticalLine(this.verticalLines[i], movingCoords)
    }
    for (let i = this.horizontalLines.length; i--;) {
      this.drawHorizontalLine(this.horizontalLines[i], movingCoords)
    }
    // this.canvas.calcOffset()
  }

  private clearGuideline() {
    if (!this.dirty) return
    this.dirty = false
    this.canvas.clearContext(this.canvas.getTopContext())
  }

  public dispose(): void {
    super.dispose()
    this.canvas.off(this.canvasEvents)
  }
}
