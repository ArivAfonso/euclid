/**
 * On-canvas editing of Custom (4×4 Bézier envelope) and Distort (four
 * corners) warps: while editing, the element's controls are swapped for one
 * handle per point, drawn over the warped outline. Handles follow the 3D
 * stage, and dragging inverts it, so editing also works on turned elements.
 */
import { Control, Point, util, type TPointerEvent, type Transform } from 'fabric'
import { renderCornerControl } from '@/app/fabricControls'
import {
  DEFAULT_CORNERS, DEFAULT_POINTS, WarpSettings, cloneWarp, createWarpMapper, has3D, spaceFrame, spacePoint,
  unprojectSpacePoint,
} from '@/utils/warp'
import { WarpHost, getWarpOffset, setWarp } from './warp.mixin'

type EditableHost = WarpHost & {
  __warpEditing?: boolean
  __warpSavedControls?: Record<string, Control>
  __warpEditingListeners?: () => void
}

const ACCENT = '#3b82f6'
const OUTLINE_STEPS = 48

/** The element's warp has handles to drag (even while they still form the plain box). */
export const hasWarpHandles = (obj: WarpHost) =>
  (obj.warp?.kind === 'custom' || obj.warp?.kind === 'distort') && !obj.__isCropping && obj.width > 0 && obj.height > 0

export const isWarpEditing = (obj?: WarpHost | null) => !!(obj as EditableHost | undefined)?.__warpEditing

/** Normalized handle positions of the current warp (custom net or distort corners). */
const handlePoints = (warp: WarpSettings): readonly number[] =>
  warp.kind === 'custom' ? warp.points ?? DEFAULT_POINTS : warp.corners ?? DEFAULT_CORNERS

const viewportMatrix = (obj: WarpHost) =>
  util.multiplyTransformMatrices(obj.canvas?.viewportTransform ?? [1, 0, 0, 1, 0, 0], obj.calcTransformMatrix())

/** A flat envelope point (local units around the box centre) → viewport. */
const flatToViewport = (obj: WarpHost, x: number, y: number) => {
  const warp = obj.warp as WarpSettings
  const box = { width: obj.width, height: obj.height }
  const raw = has3D(warp) ? spacePoint(spaceFrame(warp, box), x, y) : { x, y }
  const offset = getWarpOffset(obj)
  return new Point(raw.x - offset.x, raw.y - offset.y).transform(viewportMatrix(obj))
}

const handleToViewport = (obj: WarpHost, index: number) => {
  const points = handlePoints(obj.warp as WarpSettings)
  return flatToViewport(obj, (points[index * 2] - 0.5) * obj.width, (points[index * 2 + 1] - 0.5) * obj.height)
}

/** Drag a handle: pointer (parent plane) → normalized envelope point. */
const moveHandle = (index: number) => (_e: TPointerEvent, transform: Transform, x: number, y: number) => {
  const obj = transform.target as EditableHost
  const warp = obj.warp
  if (!obj.__warpEditing || !warp) return false
  // Remember the warp before the drag so undo can restore it
  const original = transform.original as any
  if (original && !('warp' in original)) original.warp = cloneWarp(warp)

  const box = { width: obj.width, height: obj.height }
  const offset = getWarpOffset(obj)
  const local = new Point(x, y).transform(util.invertTransform(obj.calcOwnMatrix()))
  let flat = { x: local.x + offset.x, y: local.y + offset.y }
  const points = [...handlePoints(warp)]
  if (has3D(warp)) {
    const guess = { x: (points[index * 2] - 0.5) * box.width, y: (points[index * 2 + 1] - 0.5) * box.height }
    flat = unprojectSpacePoint(spaceFrame(warp, box), flat, guess, Math.max(box.width, box.height))
  }
  points[index * 2] = flat.x / box.width + 0.5
  points[index * 2 + 1] = flat.y / box.height + 0.5
  setWarp(obj, warp.kind === 'custom' ? { ...warp, points } : { ...warp, corners: points }, 'content')
  return true
}

const renderHandle = (index: number) => (
  ctx: CanvasRenderingContext2D, left: number, top: number, _style: unknown, fabricObject: WarpHost,
) => {
  const custom = fabricObject.warp?.kind === 'custom'
  const corner = !custom || index === 0 || index === 3 || index === 12 || index === 15
  if (corner) return renderCornerControl(ctx, left, top)
  const inner = index === 5 || index === 6 || index === 9 || index === 10
  ctx.save()
  ctx.fillStyle = '#ffffff'
  ctx.strokeStyle = ACCENT
  ctx.lineWidth = 2
  ctx.beginPath()
  if (inner) ctx.rect(left - 3.5, top - 3.5, 7, 7)
  else ctx.arc(left, top, 4, 0, Math.PI * 2)
  ctx.fill()
  ctx.stroke()
  ctx.restore()
}

/** Warped outline plus, for Custom, the dashed control net. */
const renderFrame = (ctx: CanvasRenderingContext2D, _left: number, _top: number, _style: unknown, fabricObject: WarpHost) => {
  const obj = fabricObject
  const warp = obj.warp
  if (!warp || !hasWarpHandles(obj)) return
  const box = { width: obj.width, height: obj.height }
  const map = createWarpMapper(warp, box)
  const offset = getWarpOffset(obj)
  const matrix = viewportMatrix(obj)
  const toView = (u: number, v: number) => {
    const p = map(u, v)
    return new Point(p.x - offset.x, p.y - offset.y).transform(matrix)
  }
  ctx.save()
  ctx.strokeStyle = ACCENT
  ctx.lineWidth = 1.5
  ctx.beginPath()
  const edge = (from: [number, number], to: [number, number], first: boolean) => {
    for (let i = 0; i <= OUTLINE_STEPS; i++) {
      const t = i / OUTLINE_STEPS
      const p = toView(from[0] + (to[0] - from[0]) * t, from[1] + (to[1] - from[1]) * t)
      if (first && i === 0) ctx.moveTo(p.x, p.y)
      else ctx.lineTo(p.x, p.y)
    }
  }
  edge([0, 0], [1, 0], true)
  edge([1, 0], [1, 1], false)
  edge([1, 1], [0, 1], false)
  edge([0, 1], [0, 0], false)
  ctx.closePath()
  ctx.stroke()

  if (warp.kind === 'custom') {
    const points = handlePoints(warp)
    const at = (row: number, col: number) => {
      const k = (row * 4 + col) * 2
      return flatToViewport(obj, (points[k] - 0.5) * box.width, (points[k + 1] - 0.5) * box.height)
    }
    ctx.lineWidth = 1
    ctx.setLineDash([4, 3])
    ctx.strokeStyle = 'rgba(59, 130, 246, 0.75)'
    ctx.beginPath()
    for (let a = 0; a < 4; a++) {
      for (let b = 0; b < 3; b++) {
        const p = at(a, b), q = at(a, b + 1)
        ctx.moveTo(p.x, p.y)
        ctx.lineTo(q.x, q.y)
        const r = at(b, a), s = at(b + 1, a)
        ctx.moveTo(r.x, r.y)
        ctx.lineTo(s.x, s.y)
      }
    }
    ctx.stroke()
  }
  ctx.restore()
}

const buildControls = (obj: WarpHost): Record<string, Control> => {
  const controls: Record<string, Control> = {
    // Drawn first, so the handles sit on top; too small to grab
    warpFrame: new Control({
      x: 0,
      y: 0,
      sizeX: 0.0001,
      sizeY: 0.0001,
      touchSizeX: 0.0001,
      touchSizeY: 0.0001,
      cursorStyleHandler: () => '',
      render: renderFrame as any,
    }),
  }
  const count = handlePoints(obj.warp as WarpSettings).length / 2
  for (let i = 0; i < count; i++) {
    controls[`warp${i}`] = new Control({
      positionHandler: (_dim, _matrix, fabricObject) => handleToViewport(fabricObject as WarpHost, i),
      actionHandler: moveHandle(i) as any,
      actionName: 'warp',
      cursorStyle: 'crosshair',
      render: renderHandle(i) as any,
    })
  }
  return controls
}

/** Swap the element's controls for its warp handles. */
export const enterWarpEditing = (obj: WarpHost) => {
  const host = obj as EditableHost
  if (host.__warpEditing || !hasWarpHandles(obj)) return false
  host.__warpEditing = true
  host.__warpSavedControls = obj.controls as Record<string, Control>
  obj.controls = buildControls(obj)
  const exit = () => exitWarpEditing(obj)
  obj.on('deselected', exit)
  obj.on('editing:entered' as any, exit)
  host.__warpEditingListeners = () => {
    obj.off('deselected', exit)
    obj.off('editing:entered' as any, exit)
  }
  obj.setCoords()
  obj.canvas?.requestRenderAll()
  obj.canvas?.fire('warp:editing' as any, { target: obj, editing: true })
  return true
}

/** Back to the normal resize / rotate handles. */
export const exitWarpEditing = (obj: WarpHost) => {
  const host = obj as EditableHost
  if (!host.__warpEditing) return
  host.__warpEditing = false
  host.__warpEditingListeners?.()
  host.__warpEditingListeners = undefined
  if (host.__warpSavedControls) obj.controls = host.__warpSavedControls
  host.__warpSavedControls = undefined
  obj.setCoords()
  obj.canvas?.requestRenderAll()
  obj.canvas?.fire('warp:editing' as any, { target: obj, editing: false })
}
