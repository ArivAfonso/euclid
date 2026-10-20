import { Canvas, Object as FabricObject, Point, TPointerEventInfo, XY, util } from 'fabric'
import type { ColorStop } from '@/types/elements'
import { renderCornerControl } from '@/app/fabricControls'
import {
  GradientGeometry, GradientKind, HandleId, PageSize, geometryHandles, gradientAngle, moveHandle, offsetAtPointer, stopPosition,
} from '@/utils/gradientGeometry'

export interface GradientOverlayState {
  kind: GradientKind
  geometry: GradientGeometry
  stops: ColorStop[]
}

interface GradientOverlayOptions {
  /** The page (workspace rect) the gradient fills. */
  getPage: () => FabricObject | undefined
  getState: () => GradientOverlayState | null
  /** Called on every drag step (`done` false) and once on release (`done` true). */
  onChange: (state: GradientOverlayState, done: boolean) => void
  /** Double-click on the track: add a colour stop at `offset` (0–1). */
  onAddStop: (offset: number) => void
  /** Esc, a click off the controls, or selecting an object: leave gradient editing. */
  onExit: () => void
}

type Grab = { type: 'handle'; id: HandleId } | { type: 'stop'; index: number } | { type: 'track' }

/** Screen px within which the pointer grabs a handle / stop / the track. */
const HIT_RADIUS = 9
/** Colour stop discs: blue rim, white ring, colour centre (screen px radii). */
const STOP_RIM = 8
const STOP_RING = 6.5
const STOP_FILL = 4.5
/** Shift-drag snaps handle directions to this many degrees, like object rotation. */
const SNAP_DEG = 15
// Same blue as the selection box (useCanvas initConf)
const ACCENT = 'rgb(59, 130, 246)'
const ACCENT_SOFT = 'rgba(59, 130, 246, 0.3)'
const HALO = 'rgba(255, 255, 255, 0.7)'
const SHADOW_COLOR = 'rgba(0, 0, 0, 0.35)'

const cloneState = (state: GradientOverlayState): GradientOverlayState => ({
  kind: state.kind,
  geometry: JSON.parse(JSON.stringify(state.geometry)),
  stops: state.stops.map((stop) => ({ ...stop })),
})

const sameGrab = (a: Grab | null, b: Grab | null) => JSON.stringify(a) === JSON.stringify(b)

const distanceToSegment = (p: XY, a: XY, b: XY) => {
  const abx = b.x - a.x, aby = b.y - a.y
  const lengthSq = abx * abx + aby * aby
  const t = lengthSq < 1e-9 ? 0 : Math.min(1, Math.max(0, ((p.x - a.x) * abx + (p.y - a.y) * aby) / lengthSq))
  return Math.hypot(p.x - (a.x + abx * t), p.y - (a.y + aby * t))
}

/** The handle a direction handle turns around (for Shift snapping and the angle badge). */
const PIVOTS: Partial<Record<HandleId, HandleId>> = { start: 'end', end: 'start', a: 'center', handle: 'center' }

/**
 * Figma-style on-canvas editor for the page's background gradient:
 * - linear: a track from start to end handle, colour stops along it
 * - radial: centre, main-axis and width handles on an ellipse, stops along the main axis
 * - angular: centre and start-angle handle on a circle, stops around it
 *
 * All kinds share the selection box's look: blue track (the path stops
 * follow) and dashed guides, white/blue corner handles, a dimension-style
 * badge while dragging, and Shift to snap directions to 15°. Colour stops are
 * the same handles filled with their colour, sitting on the track;
 * double-click the track to add one.
 *
 * Drawn on fabric's top layer; the page itself is not selectable, so the
 * overlay handles its own pointer events.
 */
export class GradientOverlay {
  private grab: Grab | null = null
  private hover: Grab | null = null
  private liveState: GradientOverlayState | null = null
  private savedCanvasFlags: { selection: boolean } | null = null
  private readonly handlers: Record<string, (opt: any) => void>

  constructor(private readonly canvas: Canvas, private readonly options: GradientOverlayOptions) {
    this.handlers = {
      'after:render': this.draw,
      'mouse:down:before': this.onDown,
      'mouse:move': this.onMove,
      'mouse:up': this.onUp,
      'mouse:dblclick': this.onDoubleClick,
      'selection:created': this.exit,
    }
    canvas.on(this.handlers as any)
    window.addEventListener('keydown', this.onKeyDown, true)
    canvas.requestRenderAll()
  }

  dispose() {
    this.canvas.off(this.handlers as any)
    window.removeEventListener('keydown', this.onKeyDown, true)
    this.release()
    this.canvas.contextTopDirty = true
    this.canvas.requestRenderAll()
  }

  /** Redraw after the gradient changed from the sidebar. */
  refresh() {
    this.canvas.requestRenderAll()
  }

  private get state() {
    return this.grab ? this.liveState ?? this.options.getState() : this.options.getState()
  }

  private pageSize(page: FabricObject): PageSize {
    return { width: page.width, height: page.height }
  }

  /** Page pixels (from its top-left) → viewport (screen) pixels. */
  private toViewport(page: FabricObject, p: XY): Point {
    const matrix = util.multiplyTransformMatrices(this.canvas.viewportTransform, page.calcTransformMatrix())
    return new Point(p.x - page.width / 2, p.y - page.height / 2).transform(matrix)
  }

  private toPage(page: FabricObject, p: XY): XY {
    const matrix = util.multiplyTransformMatrices(this.canvas.viewportTransform, page.calcTransformMatrix())
    const local = new Point(p.x, p.y).transform(util.invertTransform(matrix))
    return { x: local.x + page.width / 2, y: local.y + page.height / 2 }
  }

  /** Geometry handles in viewport pixels. */
  private viewHandles(page: FabricObject, state: GradientOverlayState) {
    return geometryHandles(state.kind, state.geometry, this.pageSize(page))
      .map((h) => ({ id: h.id, point: this.toViewport(page, h.point) }))
  }

  /** Each colour stop's spot on the track, in viewport pixels. */
  private stopPoints(page: FabricObject, state: GradientOverlayState): Point[] {
    return state.stops.map((stop) =>
      this.toViewport(page, stopPosition(state.kind, state.geometry, this.pageSize(page), stop.offset)))
  }

  private nearTrack(page: FabricObject, state: GradientOverlayState, pointer: XY) {
    const handles = this.viewHandles(page, state)
    const handle = (id: HandleId) => handles.find((h) => h.id === id)!.point
    if (state.kind === 'conic') {
      const c = handle('center'), h = handle('handle')
      return Math.abs(Math.hypot(pointer.x - c.x, pointer.y - c.y) - Math.hypot(h.x - c.x, h.y - c.y)) <= HIT_RADIUS
    }
    const [from, to] = state.kind === 'linear' ? [handle('start'), handle('end')] : [handle('center'), handle('a')]
    return distanceToSegment(pointer, from, to) <= HIT_RADIUS
  }

  private hitTest(pointer: XY): Grab | null {
    const page = this.options.getPage()
    const state = this.options.getState()
    if (!page || !state) return null
    const near = (p: XY) => Math.hypot(p.x - pointer.x, p.y - pointer.y) <= HIT_RADIUS
    // Geometry handles win where a stop sits right on one (the ends of a line, a circle's start)
    for (const handle of this.viewHandles(page, state)) {
      if (near(handle.point)) return { type: 'handle', id: handle.id }
    }
    const points = this.stopPoints(page, state)
    for (let index = points.length - 1; index >= 0; index--) {
      if (near(points[index])) return { type: 'stop', index }
    }
    return this.nearTrack(page, state, pointer) ? { type: 'track' } : null
  }

  private cursorFor(grab: Grab) {
    return grab.type === 'stop' ? 'pointer' : grab.type === 'track' ? 'copy' : 'move'
  }

  private exit = () => {
    // Defer: the exit disposes this overlay, which shouldn't happen mid-dispatch
    queueMicrotask(() => this.options.onExit())
  }

  private onKeyDown = (e: KeyboardEvent) => {
    if (e.key !== 'Escape') return
    e.stopPropagation()
    this.exit()
  }

  private onDown = (opt: TPointerEventInfo) => {
    if (!opt.e) return
    const grab = this.hitTest(this.canvas.getViewportPoint(opt.e))
    const state = this.options.getState()
    if (!state) return
    if (!grab) {
      // A click off the controls ends editing and carries on as a normal click
      this.exit()
      return
    }
    this.grab = grab
    this.liveState = cloneState(state)
    // Keep fabric from selecting / dragging what lies under the handle or starting a selection box
    this.savedCanvasFlags = { selection: this.canvas.selection }
    this.canvas.selection = false
    ;(this.canvas as any)._target = undefined
  }

  private onMove = (opt: TPointerEventInfo) => {
    if (!opt.e) return
    const pointer = this.canvas.getViewportPoint(opt.e)
    if (!this.grab) {
      const hover = this.hitTest(pointer)
      if (hover) this.canvas.setCursor(this.cursorFor(hover))
      if (!sameGrab(hover, this.hover)) {
        this.hover = hover
        this.canvas.requestRenderAll()
      }
      return
    }
    const page = this.options.getPage()
    const state = this.liveState
    if (!page || !state || this.grab.type === 'track') return
    const size = this.pageSize(page)
    let at = this.toPage(page, pointer)
    if (this.grab.type === 'handle') {
      const pivotId = PIVOTS[this.grab.id]
      if (opt.e.shiftKey && pivotId) at = this.snapAround(state, size, pivotId, at)
      state.geometry = moveHandle(state.kind, state.geometry, size, this.grab.id, at)
    } else {
      state.stops[this.grab.index].offset = offsetAtPointer(state.kind, state.geometry, size, at)
    }
    this.canvas.setCursor(this.cursorFor(this.grab))
    this.options.onChange(cloneState(state), false)
    this.canvas.requestRenderAll()
  }

  /** Turn `at` around the pivot handle to the nearest SNAP_DEG step, keeping its distance. */
  private snapAround(state: GradientOverlayState, size: PageSize, pivotId: HandleId, at: XY): XY {
    const pivot = geometryHandles(state.kind, state.geometry, size).find((h) => h.id === pivotId)!.point
    const dx = at.x - pivot.x, dy = at.y - pivot.y
    const step = (SNAP_DEG * Math.PI) / 180
    const angle = Math.round(Math.atan2(dy, dx) / step) * step
    const distance = Math.hypot(dx, dy)
    return { x: pivot.x + Math.cos(angle) * distance, y: pivot.y + Math.sin(angle) * distance }
  }

  private onUp = () => {
    if (!this.grab) return
    const grab = this.grab
    const state = this.liveState
    this.release()
    // Stops must stay in order for the gradient
    if (state && grab.type !== 'track') {
      this.options.onChange({ ...state, stops: [...state.stops].sort((a, b) => a.offset - b.offset) }, true)
    }
    this.canvas.requestRenderAll()
  }

  private onDoubleClick = (opt: TPointerEventInfo) => {
    if (!opt.e) return
    const pointer = this.canvas.getViewportPoint(opt.e)
    const page = this.options.getPage()
    const state = this.options.getState()
    if (!page || !state || this.hitTest(pointer)?.type !== 'track') return
    this.options.onAddStop(offsetAtPointer(state.kind, state.geometry, this.pageSize(page), this.toPage(page, pointer)))
  }

  private release() {
    this.grab = null
    this.liveState = null
    if (this.savedCanvasFlags) this.canvas.selection = this.savedCanvasFlags.selection
    this.savedCanvasFlags = null
  }

  private draw = () => {
    const page = this.options.getPage()
    const state = this.state
    if (!page || !state) return
    const ctx = this.canvas.getTopContext()
    const handles = this.viewHandles(page, state)
    const handle = (id: HandleId) => handles.find((h) => h.id === id)!.point

    ctx.save()
    // Track the stops follow, plus dashed guides for the rest of the shape
    const track = new Path2D()
    const guides = new Path2D()
    if (state.kind === 'linear') {
      const start = handle('start'), end = handle('end')
      track.moveTo(start.x, start.y)
      track.lineTo(end.x, end.y)
    } else if (state.kind === 'radial') {
      const c = handle('center'), a = handle('a'), b = handle('b')
      track.moveTo(c.x, c.y)
      track.lineTo(a.x, a.y)
      guides.moveTo(c.x, c.y)
      guides.lineTo(b.x, b.y)
      // Unit circle → the ellipse with axes c→a and c→b
      const circle = new Path2D()
      circle.arc(0, 0, 1, 0, Math.PI * 2)
      guides.addPath(circle, new DOMMatrix([a.x - c.x, a.y - c.y, b.x - c.x, b.y - c.y, c.x, c.y]))
    } else {
      const c = handle('center'), h = handle('handle')
      track.arc(c.x, c.y, Math.hypot(h.x - c.x, h.y - c.y), 0, Math.PI * 2)
      guides.moveTo(c.x, c.y)
      guides.lineTo(h.x, h.y)
    }
    this.strokeLine(ctx, guides, 1, [4, 3])
    // The track thickens on hover to hint that it takes double-clicks
    this.strokeLine(ctx, track, this.hover?.type === 'track' && !this.grab ? 3 : 2)

    // Geometry handles: the selection box's corner handles
    const activeHandle = this.grab?.type === 'handle' ? this.grab.id : this.hover?.type === 'handle' ? this.hover.id : null
    for (const h of handles) {
      if (h.id === activeHandle) this.drawDot(ctx, h.point, 10, ACCENT_SOFT)
      renderCornerControl(ctx, h.point.x, h.point.y)
    }

    // Colour stops sit right on the track: the same handle, filled with their colour
    const activeStop = this.grab?.type === 'stop' ? this.grab.index : this.hover?.type === 'stop' ? this.hover.index : -1
    const points = this.stopPoints(page, state)
    points.forEach((p, index) => {
      if (index === activeStop) this.drawDot(ctx, p, 12, ACCENT_SOFT)
      this.drawDot(ctx, p, STOP_RIM, ACCENT)
      this.drawDot(ctx, p, STOP_RING, '#ffffff')
      this.drawDot(ctx, p, STOP_FILL, state.stops[index].color)
    })

    // Dimension-style badge while dragging: stop position or handle direction
    if (this.grab?.type === 'stop') {
      this.drawBadge(ctx, points[this.grab.index], `${Math.round(state.stops[this.grab.index].offset * 100)}%`)
    } else if (this.grab?.type === 'handle' && PIVOTS[this.grab.id]) {
      this.drawBadge(ctx, handle(this.grab.id), `${gradientAngle(state.kind, state.geometry, this.pageSize(page))}°`)
    }
    ctx.restore()
    // Have fabric wipe the top layer on the next render
    this.canvas.contextTopDirty = true
  }

  /** Blue line over a faint white halo, so it also reads on blue fills. */
  private strokeLine(ctx: CanvasRenderingContext2D, path: Path2D, width: number, dash: number[] = []) {
    ctx.setLineDash(dash)
    ctx.lineWidth = width + 2
    ctx.strokeStyle = HALO
    ctx.stroke(path)
    ctx.lineWidth = width
    ctx.strokeStyle = ACCENT
    ctx.stroke(path)
    ctx.setLineDash([])
  }

  private drawDot(ctx: CanvasRenderingContext2D, p: XY, radius: number, fill: string) {
    ctx.beginPath()
    ctx.arc(p.x, p.y, radius, 0, Math.PI * 2)
    ctx.fillStyle = fill
    ctx.fill()
  }

  /** Same look as the selection box's size badge (fabricControls `createDimensionControl`). */
  private drawBadge(ctx: CanvasRenderingContext2D, at: XY, text: string) {
    const fontSize = 11
    const isDark = document.documentElement.classList.contains('dark')
    ctx.save()
    ctx.font = `600 ${fontSize}px -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif`
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    const width = ctx.measureText(text).width + 18
    const height = fontSize + 12
    const x = at.x, y = at.y + 26
    ctx.beginPath()
    ctx.roundRect(x - width / 2, y - height / 2, width, height, 5)
    ctx.fillStyle = isDark ? 'rgba(0, 0, 0, 0.92)' : 'rgba(255, 255, 255, 0.96)'
    ctx.fill()
    ctx.lineWidth = 1
    ctx.strokeStyle = isDark ? 'rgba(255, 255, 255, 0.72)' : 'rgba(0, 0, 0, 0.42)'
    ctx.stroke()
    ctx.fillStyle = isDark ? '#d4d4d8' : '#000000'
    ctx.fillText(text, x, y + 0.5)
    ctx.restore()
  }
}
