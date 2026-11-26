import { Keybinding } from './keybinding'
import { Disposable } from '@/utils/lifecycle'
import { computed, watchEffect } from 'vue'
// import { useThemes } from '@/hooks/useThemes'
import { DesignUnitMode } from '@/configs/background'
import { isMobile } from '@/utils/common'
import { TAxis, Point, Rect as fabricRect, Object as FabricObject, TPointerEventInfo, TPointerEvent } from 'fabric'
import { useMainStore, useTemplatesStore } from '@/store'
import { storeToRefs } from 'pinia'
import { px2mm, px2inch, mm2px, inch2px } from '@/utils/image'
import { ElementNames } from '@/types/elements'
import type { FabricCanvas } from './fabricCanvas'
import { ReferenceLine, applyGuideState, createReferenceLine } from '@/extension/object/ReferenceLine'
import { WorkSpaceDrawType } from '@/configs/canvas'
import useGuideState from '@/hooks/useGuideState'

type Rect = { left: number; top: number; width: number; height: number }

/**
 * Configuration
 */
export interface RulerOptions {
  /**
   * Ruler width and height
   * @default 10
   */
  ruleSize?: number

  /**
   * Font size
   * @default 10
   */
  fontSize?: number

  /**
   * Whether ruler is enabled
   * @default false
   */
  enabled?: boolean

  /**
   * Whether a grid is drawn across the whole canvas, aligned with the ruler ticks
   * @default false
   */
  showGrid?: boolean

  /**
   * Whether the selected objects get the full overlay on the rulers (band,
   * edge bar and value badges). The shaded span then shows the artboard
   * instead of the selection.
   * @default false
   */
  highlightSelection?: boolean

  /**
   * Translucent glass tint, laid over the frosted canvas content
   */
  backgroundColor?: string

  /**
   * CSS filter frosting the canvas content seen through the rulers
   */
  backdropFilter?: string

  /**
   * Light catch along the top edge of the glass
   */
  edgeColor?: string

  /**
   * Tint laid over the shaded spans: the selected objects, or the artboard
   * while `highlightSelection` is on
   */
  pageColor?: string

  /**
   * Text color
   */
  textColor?: string

  /**
   * Border color
   */
  borderColor?: string

  /**
   * Tick mark color
   */
  tickColor?: string

  /**
   * Highlight color (selection band)
   */
  highlightColor?: string

  /**
   * Accent color for the selection edges and their value badges
   */
  accentColor?: string

  /**
   * Text color inside the selection value badges
   */
  accentTextColor?: string

  /**
   * Grid line color
   */
  gridColor?: string

  /**
   * Number of grid lines per major ruler tick (1 = major ticks only)
   * @default 2
   */
  gridDensity?: number

  /**
   * Unit name
   */
  unitName: string

}

export type HighlightRect = {skip?: TAxis} & Rect

type SelectionLabel = { text: string; center: number; halfWidth: number }
type SelectionMarker = { start: number; end: number; labels: SelectionLabel[] }

const RULER_FONT = `-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif`

// Tick lengths, measured from the edge facing the canvas
const TICK_MAJOR = 12
const TICK_MEDIUM = 8
const TICK_MINOR = 5

// Space between a label's baseline and the top of its major tick
const LABEL_OFFSET = 2
// Selection badge padding and the minimum space kept around labels
const BADGE_PADDING_X = 4
const BADGE_PADDING_Y = 2.5
const LABEL_GAP = 6
// Thickness of the bar marking the selection along the canvas edge
const SELECTION_BAR = 3

/**
 * The glass tokens from tailwindcss.scss (`.glass`), so the rulers frost
 * exactly like the menus, popovers and toolbars. Read when the theme changes;
 * the fallbacks are the same values, for when the stylesheet isn't there.
 */
let canvasFilterSupport: boolean | undefined

/**
 * Whether canvas 2D contexts apply `filter` (blur, saturate …). Chromium
 * (WebView2) does; older WebKit (macOS, Linux) ignores it, so the rulers can't
 * frost what is under them there.
 */
export const supportsCanvasFilter = (): boolean => {
  if (canvasFilterSupport !== undefined) return canvasFilterSupport
  try {
    const ctx = document.createElement('canvas').getContext('2d')
    if (!ctx || !('filter' in ctx)) return (canvasFilterSupport = false)
    ctx.filter = 'blur(2px)'
    canvasFilterSupport = ctx.filter === 'blur(2px)'
  } catch {
    canvasFilterSupport = false
  }
  return canvasFilterSupport
}

const readGlassStyle = (dark: boolean) => {
  const style = typeof document === 'undefined' ? null : getComputedStyle(document.documentElement)
  const token = (name: string, light: string, darkValue: string) =>
    style?.getPropertyValue(name).trim() || (dark ? darkValue : light)
  const glass = token('--glass', '0 0% 100% / 0.78', '0 0% 11% / 0.78')
  return {
    // Without a frosted backdrop, a nearly solid tint keeps the canvas from showing through sharp
    fill: `hsl(${supportsCanvasFilter() ? glass : glass.replace(/\/\s*[\d.]+%?\s*$/, '/ 0.95')})`,
    backdrop: token('--glass-backdrop', 'blur(20px) saturate(160%) brightness(1.1)', 'blur(20px) saturate(160%) brightness(0.5)'),
    border: `hsl(${token('--glass-border', '0 0% 0% / 0.08', '0 0% 100% / 0.09')})`,
    highlight: `hsl(${token('--glass-highlight', '0 0% 100% / 0.75', '0 0% 100% / 0.07')})`,
  }
}

export class FabricRuler extends Disposable {
  private canvasEvents
  private renderEvents
  private canvasEventsAttached = false
  private renderListenerAttached = false
  public lastCursor: string
  public workSpaceDraw?: fabricRect
  public options: Required<RulerOptions>
  public tempReferenceLine?: ReferenceLine
  private activeOn: string = "up"
  /** Scratch copies of what lies under each ruler strip, reused every frame */
  private backdropBuffers: HTMLCanvasElement[] = []
  private objectRect: undefined | {
    x: HighlightRect[],
    y: HighlightRect[]
  }

  constructor(private readonly canvas: FabricCanvas) {
    super()
    this.lastCursor = this.canvas.defaultCursor
    // Merge default config
    this.options = Object.assign({
      ruleSize: 25,
      fontSize: 10,
      enabled: isMobile() ? false : true,
      showGrid: false,
      highlightSelection: localStorage.getItem('rulerSelectionHighlight') === 'true',
      gridDensity: Number(localStorage.getItem('gridDensity')) || 2,
    })

    const mainStore = useMainStore()
    const { unitMode, isDarkMode } = storeToRefs(mainStore)
    
    watchEffect(() => {
      const unitName = DesignUnitMode.filter(ele => ele.id === unitMode.value)[0].name
      // The theme class is already on <html> here, so these are the current theme's
      const glass = readGlassStyle(isDarkMode.value)
      this.options = {
        ...this.options,
        backgroundColor: glass.fill,
        backdropFilter: glass.backdrop,
        edgeColor: glass.highlight,
        borderColor: glass.border,
        ...(isDarkMode.value
          ? {
              // Same contrast as before: shaded spans lighter in dark mode, darker in light mode
              pageColor: 'hsla(0, 0%, 100%, 0.05)',
              tickColor: 'hsl(0, 0%, 40%)',
              highlightColor: 'hsla(0, 0%, 80%, 0.10)',
              accentColor: 'hsl(0, 0%, 44%)',
              accentTextColor: 'hsl(0, 0%, 100%)',
              gridColor: 'hsla(0, 0%, 55%, 0.35)',
              textColor: 'hsl(0, 0%, 60%)',
              unitName: unitName,
            }
          : {
              pageColor: 'hsla(0, 0%, 0%, 0.04)',
              tickColor: 'hsl(0, 0%, 62%)',
              highlightColor: 'hsla(0, 0%, 20%, 0.07)',
              accentColor: 'hsl(0, 0%, 42%)',
              accentTextColor: 'hsl(0, 0%, 100%)',
              gridColor: 'hsla(0, 0%, 45%, 0.3)',
              textColor: 'hsl(0, 0%, 42%)',
              unitName: unitName,
            }),
      }
      this.render({ ctx: this.canvas.contextContainer })
    })
    
    this.canvasEvents = {
      'mouse:move': this.mouseMove.bind(this),
      'mouse:down': this.mouseDown.bind(this),
      'mouse:up': this.mouseUp.bind(this),
      'referenceline:moving': this.referenceLineMoving.bind(this),
      'referenceline:mouseup': this.referenceLineMouseup.bind(this),
    }
    this.renderEvents = {
      'after:render': this.render.bind(this),
    }
    this.enabled = this.options.enabled
    canvas.rulerInstance = this
  }

  public getPointHover(point: Point): 'vertical' | 'horizontal' | '' {
    if (
      new fabricRect({
        left: 0,
        top: 0,
        width: this.options.ruleSize,
        height: this.canvas.height,
        absolutePositioned: true,
      }).containsPoint(point)
    ) {
      return 'vertical';
    } else if (
      new fabricRect({
        left: 0,
        top: 0,
        width: this.canvas.width, 
        height: this.options.ruleSize,
        absolutePositioned: true,
      }).containsPoint(point)
    ) {
      return 'horizontal';
    }
    return '';
  }

  /** The square where both rulers meet, which opens the guides panel */
  private isPointOnCorner(point: Point) {
    const { ruleSize } = this.options
    return point.x >= 0 && point.x <= ruleSize && point.y >= 0 && point.y <= ruleSize
  }

  private mouseMove(e: TPointerEventInfo<TPointerEvent>) {
    if (!e.viewportPoint) return
    if (this.tempReferenceLine && e.scenePoint) {
      const pos: Partial<ReferenceLine> = {};
      if (this.tempReferenceLine.axis === 'horizontal') {
        pos.top = e.scenePoint.y;
      } 
      else {
        pos.left = e.scenePoint.x;
      }
      this.tempReferenceLine.set({ ...pos, visible: true });
      this.canvas.renderAll();
      const event = this.getCommonEventInfo(e) as any;
      this.canvas.fire('object:moving', event);
      this.tempReferenceLine.fire('moving', event);
    }
    const status = this.getPointHover(e.viewportPoint)
    this.canvas.defaultCursor = this.lastCursor
    if (!status) return
    this.lastCursor = this.canvas.defaultCursor
    if (this.isPointOnCorner(e.viewportPoint)) {
      this.canvas.defaultCursor = 'pointer'
      return
    }
    this.canvas.defaultCursor = status === 'horizontal' ? 'ns-resize' : 'ew-resize';
  }

  private mouseDown(e: TPointerEventInfo<TPointerEvent>) {
    const pointHover = this.getPointHover(e.viewportPoint)
    if (!pointHover) return
    if (this.isPointOnCorner(e.viewportPoint)) {
      useGuideState().guidesPanelOpen.value = true
      return
    }
    if (this.activeOn === 'up') {
      this.canvas.selection = false
      this.activeOn = 'down'
      const point = pointHover === 'horizontal' ? e.viewportPoint.y : e.viewportPoint.x
      this.tempReferenceLine = createReferenceLine(point, pointHover, { visible: false });
      this.canvas.add(this.tempReferenceLine)
      const templatesStore = useTemplatesStore()
      templatesStore.addElement(this.tempReferenceLine)
      this.canvas.setActiveObject(this.tempReferenceLine)
      this.canvas._setupCurrentTransform(e.e, this.tempReferenceLine, true)
      this.tempReferenceLine.fire('down', this.getCommonEventInfo(e));
    }
  }

  private getCommonEventInfo(e: TPointerEventInfo<TPointerEvent>) {
    if (!this.tempReferenceLine || !e.scenePoint) return;
    return {
      e: e.e,
      transform: this.tempReferenceLine.get('transform'),
      pointer: {
        x: e.scenePoint.x,
        y: e.scenePoint.y,
      },
      target: this.tempReferenceLine,
    };
  }

  private mouseUp(e: TPointerEventInfo<TPointerEvent>) {
    if (this.activeOn !== 'down') return;
    this.canvas.selection = true
    this.tempReferenceLine!.selectable = false
    this.canvas.renderAll()
    this.activeOn = 'up';
    // @ts-ignore
    this.tempReferenceLine?.fire('up', this.getCommonEventInfo(e));
    this.tempReferenceLine = undefined;
    // A new guide brings hidden guides back, and follows "Lock Guides"
    const { showGuides } = useGuideState()
    showGuides.value = true
    applyGuideState(this.canvas)
  }

  public setWorkSpaceDraw() {
    this.workSpaceDraw = this.canvas.getObjects().filter(item => item.id === WorkSpaceDrawType)[0] as fabricRect
  }

  public isRectOut(object: FabricObject, target: ReferenceLine): boolean {
    // const { top, height, left, width } = object;

    // if (top === undefined || height === undefined || left === undefined || width === undefined) {
    //   return false;
    // }

    // const targetRect = target.getBoundingRect(true, true);
    // const {
    //   top: targetTop,
    //   height: targetHeight,
    //   left: targetLeft,
    //   width: targetWidth,
    // } = targetRect;

    // if (target.isHorizontal() && (top > targetTop + 1 || top + height < targetTop + targetHeight - 1)) {
    //   return true;
    // } 
    // else if (!target.isHorizontal() && (left > targetLeft + 1 || left + width < targetLeft + targetWidth - 1)) {
    //   return true;
    // }

    return false;
  };

  referenceLineMoving(e: any) {
    if (!this.workSpaceDraw) {
      this.setWorkSpaceDraw();
      return;
    }
    const { target } = e;
    if (this.isRectOut(this.workSpaceDraw, target)) {
      target.moveCursor = 'not-allowed';
    }
  } 

  referenceLineMouseup(e: any) {
    if (!this.workSpaceDraw) {
      this.setWorkSpaceDraw();
      return;
    }
    const { target } = e;
    if (this.isRectOut(this.workSpaceDraw, target)) {
      this.canvas.remove(target);
      this.canvas.setCursor(this.canvas.defaultCursor ?? '');
    }
  }

  public get enabled() {
    return this.options.enabled
  }

  public set enabled(value) {
    this.options.enabled = value
    this.updateCanvasEventListeners()
    this.updateRenderListener()
    this.canvas.requestRenderAll()
  }

  public get showGrid() {
    return this.options.showGrid
  }

  /**
   * Toggle the grid drawn across the whole canvas. The grid is rendered
   * independently from the ruler strips.
   */
  public get gridDensity() {
    return this.options.gridDensity
  }

  public set gridDensity(value) {
    this.options.gridDensity = value
  }

  public set showGrid(value) {
    this.options.showGrid = value
    this.updateRenderListener()
    this.canvas.requestRenderAll()
  }

  public get highlightSelection() {
    return this.options.highlightSelection
  }

  public set highlightSelection(value) {
    this.options.highlightSelection = value
    this.canvas.requestRenderAll()
  }

  /**
   * Mouse interactions (reference lines, cursor) only exist while the ruler
   * strips are visible.
   */
  private updateCanvasEventListeners() {
    if (this.canvasEventsAttached === this.options.enabled) return
    if (this.options.enabled) {
      this.canvas.on(this.canvasEvents)
    } else {
      this.canvas.off(this.canvasEvents)
    }
    this.canvasEventsAttached = this.options.enabled
  }

  /**
   * The canvas must be re-rendered after every draw as long as the ruler or
   * the grid is visible.
   */
  private updateRenderListener() {
    const shouldListen = this.options.enabled || this.options.showGrid
    if (this.renderListenerAttached === shouldListen) return
    if (shouldListen) {
      this.canvas.on(this.renderEvents)
    } else {
      this.canvas.off(this.renderEvents)
    }
    this.renderListenerAttached = shouldListen
  }

  /**
   * Get canvas dimensions
   */
  private getSize() {
    return {
      width: this.canvas.width,
      height: this.canvas.height,
    }
  }

  private render({ ctx }: { ctx: CanvasRenderingContext2D }) {
    if (ctx !== this.canvas.contextContainer) return
    const { enabled, showGrid } = this.options
    if (!enabled && !showGrid) return

    // Draw the grid first so the ruler strips stay readable on top of it
    if (showGrid) this.drawGrid(ctx)
    if (!enabled) return

    const { viewportTransform: vpt } = this.canvas

    // Calculate element rectangle
    this.calcObjectRect()

    // Spans raised to the page color: the artboard while the selection
    // overlay is on (the overlay already marks the selection), otherwise the
    // selected objects themselves
    const { highlightSelection } = this.options
    // Artboard bounds without its stroke, so edge guides line up with the shading
    const page = highlightSelection ? this.canvas.getObjects().find((item) => item.id === WorkSpaceDrawType) : undefined
    const pageRect = page && { left: page.left, top: page.top, width: page.width * page.scaleX, height: page.height * page.scaleY }
    const getShadedRects = (axis: 'x' | 'y'): Rect[] => {
      if (highlightSelection) return pageRect ? [pageRect] : []
      // Skip specified rectangle
      return this.objectRect?.[axis].filter((rect) => rect.skip !== axis) ?? []
    }

    // Frost what lies under the rulers, then lay the glass tint over it
    this.drawBackdrop(ctx)

    // Draw ruler
    this.draw({
      ctx,
      isHorizontal: true,
      rulerLength: this.getSize().width,
      startCalibration: -(vpt[4] / vpt[0]),
      shadedRects: getShadedRects('x'),
    })
    this.draw({
      ctx,
      isHorizontal: false,
      rulerLength: this.getSize().height,
      startCalibration: -(vpt[5] / vpt[3]),
      shadedRects: getShadedRects('y'),
    })

    // Corner where both rulers meet, showing the active unit
    const { borderColor, backgroundColor, edgeColor, textColor, ruleSize, unitName } = this.options
    const cornerFontSize = 9
    ctx.save()
    ctx.fillStyle = backgroundColor
    ctx.fillRect(0, 0, ruleSize, ruleSize)
    // The glass's top-edge light catch, continuing the horizontal ruler's
    ctx.fillStyle = edgeColor
    ctx.fillRect(0, 0, ruleSize, 1)
    ctx.fillStyle = borderColor
    ctx.fillRect(ruleSize - 1, 0, 1, ruleSize)
    ctx.fillRect(0, ruleSize - 1, ruleSize, 1)
    ctx.fillStyle = textColor
    ctx.font = `600 ${cornerFontSize}px ${RULER_FONT}`
    ctx.textAlign = 'center'
    ctx.textBaseline = 'alphabetic'
    // Center the cap height (all-caps text has no descenders)
    ctx.fillText(unitName === 'inch' ? 'IN' : unitName.toUpperCase(), (ruleSize - 1) / 2, (ruleSize - 1 + cornerFontSize * 0.72) / 2)
    ctx.restore()
  }

  /**
   * Frosts the canvas content under both ruler strips the way CSS
   * backdrop-filter does for the other glass surfaces. Each strip's region is
   * copied out first (both before either is drawn back, so the left strip
   * never samples the already frosted top one), with its edges extended so
   * the blur doesn't fade out at the canvas border, then drawn back through
   * the glass filter. Works in device pixels.
   */
  private drawBackdrop(ctx: CanvasRenderingContext2D) {
    const { backdropFilter, ruleSize } = this.options
    const element = ctx.canvas
    const { width } = this.getSize()
    if (!backdropFilter || !width || !element.width || !element.height || !supportsCanvasFilter()) return

    const scale = element.width / width
    // Filter lengths are CSS px, but the backdrop is drawn without the retina transform
    const filter = backdropFilter.replace(/(\d*\.?\d+)px/g, (_, value) => `${Number(value) * scale}px`)
    const blur = Number(/blur\((\d*\.?\d+)px\)/.exec(backdropFilter)?.[1] ?? 0) * scale
    const pad = Math.ceil(blur * 2)
    const size = Math.round(ruleSize * scale)
    // Reaches past the inner edge, so what is about to slide under a ruler shows through
    const reach = size + pad

    const strips = [
      { clip: [0, 0, element.width, size], width: element.width, height: Math.min(element.height, reach) },
      { clip: [0, size, size, element.height - size], width: Math.min(element.width, reach), height: element.height },
    ] as const
    const buffers = strips.map((strip, index) => this.copyBackdrop(element, index, strip.width, strip.height, pad))

    strips.forEach(({ clip }, index) => {
      ctx.save()
      ctx.setTransform(1, 0, 0, 1, 0, 0)
      ctx.beginPath()
      ctx.rect(clip[0], clip[1], clip[2], clip[3])
      ctx.clip()
      ctx.filter = filter
      ctx.drawImage(buffers[index], -pad, -pad)
      ctx.restore()
    })
  }

  /**
   * Copies the top-left `width` × `height` device pixels of the canvas into a
   * reused buffer, inset by `pad` on every side, and smears the outermost rows
   * and columns into that padding.
   */
  private copyBackdrop(source: CanvasImageSource, index: number, width: number, height: number, pad: number) {
    const buffer = (this.backdropBuffers[index] ??= document.createElement('canvas'))
    const bufferWidth = width + pad * 2
    const bufferHeight = height + pad * 2
    if (buffer.width !== bufferWidth) buffer.width = bufferWidth
    if (buffer.height !== bufferHeight) buffer.height = bufferHeight
    const bufferCtx = buffer.getContext('2d')!
    bufferCtx.imageSmoothingEnabled = false
    bufferCtx.clearRect(0, 0, bufferWidth, bufferHeight)
    bufferCtx.drawImage(source, 0, 0, width, height, pad, pad, width, height)
    if (pad) {
      bufferCtx.drawImage(buffer, pad, pad, width, 1, pad, 0, width, pad)
      bufferCtx.drawImage(buffer, pad, pad + height - 1, width, 1, pad, pad + height, width, pad)
      // Columns last, so they also fill the corners from the rows just added
      bufferCtx.drawImage(buffer, pad, 0, 1, bufferHeight, 0, 0, pad, bufferHeight)
      bufferCtx.drawImage(buffer, pad + width - 1, 0, 1, bufferHeight, pad + width, 0, pad, bufferHeight)
    }
    return buffer
  }

  /**
   * Screen positions (in canvas/viewport coordinates) of the major ruler
   * ticks along one axis.
   */
  private getMajorTickPositions(rulerLength: number, startCalibration: number, subdivisions = 1) {
    const zoom = this.canvas.getZoom()
    const { gap, displayGap, toDisplay, fromDisplay } = this.getRulerMetrics(zoom)
    const unitLength = Math.ceil(rulerLength / zoom)
    // The major tick must be anchored in the selected unit, not in the
    // previous pixel position. Otherwise panning makes mm/in labels drift
    // away from their actual unit boundaries.
    const startDisplay = Math.floor((toDisplay(startCalibration) + Number.EPSILON) / displayGap) * displayGap
    const startOffset = fromDisplay(startDisplay) - startCalibration

    const positions: number[] = []
    const divisions = this.getGridDivisions(gap, zoom, subdivisions)
    for (let pos = 0; pos + startOffset <= unitLength; pos += gap) {
      for (let i = 0; i < divisions; i++) {
        positions.push((startOffset + pos + (gap * i) / divisions) * zoom)
      }
    }
    return positions
  }

  /** Grid lines per major tick, skipping subdivisions packed tighter than ~6px on screen */
  private getGridDivisions(gap: number, zoom: number, subdivisions: number) {
    return Math.max(1, Math.min(subdivisions, Math.floor((gap * zoom) / 6)))
  }

  /**
   * Distance between grid lines in scene px at the current zoom. Grid lines
   * sit on multiples of this step, exactly where `drawGrid` draws them.
   */
  public getGridStep() {
    const zoom = this.canvas.getZoom()
    if (!zoom) return undefined
    const { gap } = this.getRulerMetrics(zoom)
    return gap / this.getGridDivisions(gap, zoom, this.options.gridDensity)
  }

  /**
   * Draw a grid across the entire canvas, aligned with the major ticks of the
   * rulers (so the grid always matches the ruler units and adapts to zoom).
   */
  private drawGrid(ctx: CanvasRenderingContext2D) {
    const zoom = this.canvas.getZoom()
    if (!zoom) return

    const { viewportTransform: vpt } = this.canvas
    const { width, height } = this.getSize()
    const { gridColor, gridDensity } = this.options

    // Scene coordinates displayed at the top / left edge of the viewport,
    // the same calibration the rulers use.
    const startCalibrationX = -(vpt[4] / vpt[0])
    const startCalibrationY = -(vpt[5] / vpt[3])

    ctx.save()
    ctx.beginPath()
    ctx.strokeStyle = gridColor
    ctx.lineWidth = 1

    // Vertical lines, aligned with the horizontal ruler
    for (const position of this.getMajorTickPositions(width, startCalibrationX, gridDensity)) {
      const x = Math.round(position) + 0.5
      if (x < 0 || x > width) continue
      ctx.moveTo(x, 0)
      ctx.lineTo(x, height)
    }

    // Horizontal lines, aligned with the vertical ruler
    for (const position of this.getMajorTickPositions(height, startCalibrationY, gridDensity)) {
      const y = Math.round(position) + 0.5
      if (y < 0 || y > height) continue
      ctx.moveTo(0, y)
      ctx.lineTo(width, y)
    }

    ctx.stroke()
    ctx.restore()
  }

  private draw(opt: {ctx: CanvasRenderingContext2D, isHorizontal: boolean, rulerLength: number, startCalibration: number, shadedRects: Rect[]}) {
    const { ctx, isHorizontal, rulerLength, startCalibration, shadedRects } = opt
    const zoom = this.canvas.getZoom()

    // The major tick must be anchored in the selected unit, not in the
    // previous pixel position. Otherwise panning makes mm/in labels drift
    // away from their actual unit boundaries.
    const { gap, displayGap, toDisplay, fromDisplay } = this.getRulerMetrics(zoom)
    const unitLength = Math.ceil(rulerLength / zoom)
    const startDisplay = Math.floor((toDisplay(startCalibration) + Number.EPSILON) / displayGap) * displayGap
    const startValue = fromDisplay(startDisplay)
    const startOffset = startValue - startCalibration

    const canvasSize = this.getSize()
    const length = isHorizontal ? canvasSize.width : canvasSize.height

    const { backgroundColor, edgeColor, pageColor, borderColor, tickColor, textColor, highlightColor, accentColor, accentTextColor, ruleSize, fontSize } = this.options

    // Adds a rectangle to the current path in ruler space: `along` runs with
    // the axis, `across` is measured from the outer edge of the ruler.
    const axisRect = (along: number, across: number, alongSize: number, acrossSize: number) => {
      if (isHorizontal) ctx.rect(along, across, alongSize, acrossSize)
      else ctx.rect(across, along, acrossSize, alongSize)
    }

    ctx.save()

    // The corner square draws its own glass: keep the translucent layers
    // from stacking up under it (it covered this part of the strip anyway)
    ctx.beginPath()
    axisRect(ruleSize, 0, length - ruleSize, ruleSize)
    ctx.clip()

    // Glass tint, with the shaded spans tinted further and a single hairline
    // on the side facing the canvas
    ctx.fillStyle = backgroundColor
    ctx.beginPath()
    axisRect(0, 0, length, ruleSize)
    ctx.fill()
    if (shadedRects.length) {
      ctx.fillStyle = pageColor
      ctx.beginPath()
      shadedRects.forEach((rect) => {
        const sceneStart = isHorizontal ? rect.left : rect.top
        const sceneSize = isHorizontal ? rect.width : rect.height
        const start = Math.round((sceneStart - startCalibration) * zoom)
        const end = Math.round((sceneStart + sceneSize - startCalibration) * zoom)
        axisRect(start, 0, end - start, ruleSize)
      })
      ctx.fill()
    }
    // The glass's top-edge light catch (the vertical ruler's top is the corner)
    if (isHorizontal) {
      ctx.fillStyle = edgeColor
      ctx.fillRect(0, 0, length, 1)
    }
    ctx.fillStyle = borderColor
    ctx.beginPath()
    axisRect(0, ruleSize - 1, length, 1)
    ctx.fill()

    ctx.font = `600 ${fontSize}px ${RULER_FONT}`
    const markers = this.options.highlightSelection ? this.getSelectionMarkers(ctx, isHorizontal, startCalibration, zoom, toDisplay) : []

    // Selection band
    if (markers.length) {
      ctx.fillStyle = highlightColor
      ctx.beginPath()
      markers.forEach(({ start, end }) => axisRect(start, 0, end - start, ruleSize - 1))
      ctx.fill()
    }

    // Tick marks, rising from the canvas edge. Subdivisions are dropped
    // when they would be packed too tightly at the current zoom.
    const gapOnScreen = gap * zoom
    const divisions = gapOnScreen >= 80 ? 10 : gapOnScreen >= 30 ? 5 : 1
    ctx.fillStyle = tickColor
    ctx.beginPath()
    for (let pos = 0; pos + startOffset <= unitLength; pos += gap) {
      for (let index = 0; index < divisions; index++) {
        const position = Math.round((startOffset + pos + (gap * index) / divisions) * zoom)
        const size = index === 0 ? TICK_MAJOR : index * 2 === divisions ? TICK_MEDIUM : TICK_MINOR
        axisRect(position, ruleSize - size, 1, size)
      }
    }
    ctx.fill()

    // Labels, centered on top of their major tick. Labels hidden behind a
    // selection badge, or crowding the previous label, are skipped.
    const blocked = markers.flatMap(({ labels }) => labels.map(({ center, halfWidth }) => [center - halfWidth - 2, center + halfWidth + 2]))
    let previousEnd = -Infinity
    ctx.font = `500 ${fontSize}px ${RULER_FONT}`
    for (let pos = 0; pos + startOffset <= unitLength; pos += gap) {
      const center = Math.round((startOffset + pos) * zoom) + 0.5
      const text = this.formatLabel(startDisplay + (pos / gap) * displayGap)
      const halfWidth = ctx.measureText(text).width / 2
      if (center - halfWidth < previousEnd + LABEL_GAP) continue
      if (blocked.some(([from, to]) => center + halfWidth > from && center - halfWidth < to)) continue
      this.drawLabel(ctx, text, center, isHorizontal, textColor)
      previousEnd = center + halfWidth
    }

    // Selection: a solid bar along the canvas edge, edge lines rising to
    // the value badges, and the badges themselves
    if (markers.length) {
      ctx.fillStyle = accentColor
      ctx.beginPath()
      markers.forEach(({ start, end }) => {
        axisRect(start, ruleSize - SELECTION_BAR, Math.max(end - start, 1), SELECTION_BAR)
        axisRect(start, ruleSize - TICK_MAJOR - 1, 1, TICK_MAJOR + 1)
        if (end > start) axisRect(end - 1, ruleSize - TICK_MAJOR - 1, 1, TICK_MAJOR + 1)
      })
      ctx.fill()

      ctx.font = `600 ${fontSize}px ${RULER_FONT}`
      markers.forEach(({ labels }) => {
        labels.forEach(({ text, center, halfWidth }) => {
          this.drawLabel(ctx, text, center, isHorizontal, accentTextColor, { fill: accentColor, halfWidth })
        })
      })
    }

    ctx.restore()
  }

  /**
   * Screen extents of the selected objects along one axis, plus the badges
   * showing their start / end values. When a selection is too narrow for both
   * badges, they are pushed apart so they never overlap.
   * Expects `ctx.font` to already be the badge font.
   */
  private getSelectionMarkers(
    ctx: CanvasRenderingContext2D,
    isHorizontal: boolean,
    startCalibration: number,
    zoom: number,
    toDisplay: (value: number) => number,
  ): SelectionMarker[] {
    if (!this.objectRect) return []
    const axis = isHorizontal ? 'x' : 'y'
    const badgeHalfWidth = (text: string) => ctx.measureText(text).width / 2 + BADGE_PADDING_X

    return this.objectRect[axis]
      // Skip specified rectangle
      .filter((rect) => rect.skip !== axis)
      .map((rect) => {
        const sceneStart = isHorizontal ? rect.left : rect.top
        const sceneEnd = sceneStart + (isHorizontal ? rect.width : rect.height)
        const start = Math.round((sceneStart - startCalibration) * zoom)
        const end = Math.round((sceneEnd - startCalibration) * zoom)
        const startText = this.formatLabel(toDisplay(sceneStart), true)
        const endText = this.formatLabel(toDisplay(sceneEnd), true)

        if (startText === endText) {
          return { start, end, labels: [{ text: startText, center: (start + end) / 2, halfWidth: badgeHalfWidth(startText) }] }
        }

        const startHalfWidth = badgeHalfWidth(startText)
        const endHalfWidth = badgeHalfWidth(endText)
        let startCenter = start + 0.5
        let endCenter = end - 0.5
        const overlap = startHalfWidth + endHalfWidth + 2 - (endCenter - startCenter)
        if (overlap > 0) {
          startCenter -= overlap / 2
          endCenter += overlap / 2
        }
        return {
          start,
          end,
          labels: [
            { text: startText, center: startCenter, halfWidth: startHalfWidth },
            { text: endText, center: endCenter, halfWidth: endHalfWidth },
          ],
        }
      })
  }

  /**
   * Draws `text` centered on `center` along the ruler axis, sitting just above
   * the major ticks. Vertical ruler labels are rotated to read bottom-to-top.
   */
  private drawLabel(
    ctx: CanvasRenderingContext2D,
    text: string,
    center: number,
    isHorizontal: boolean,
    color: string,
    badge?: { fill: string; halfWidth: number },
  ) {
    const { ruleSize, fontSize } = this.options
    const baseline = ruleSize - TICK_MAJOR - LABEL_OFFSET

    ctx.save()
    if (isHorizontal) {
      ctx.translate(center, baseline)
    }
    else {
      ctx.translate(baseline, center)
      ctx.rotate(-Math.PI / 2)
    }
    if (badge) {
      // Digits have no descenders, so the badge only has to wrap the cap height
      const capHeight = fontSize * 0.72
      const height = capHeight + BADGE_PADDING_Y * 2
      ctx.fillStyle = badge.fill
      ctx.beginPath()
      ctx.roundRect(-badge.halfWidth, -capHeight - BADGE_PADDING_Y, badge.halfWidth * 2, height, height / 2)
      ctx.fill()
    }
    ctx.fillStyle = color
    ctx.textAlign = 'center'
    ctx.textBaseline = 'alphabetic'
    ctx.fillText(text, 0, 0)
    ctx.restore()
  }

  /**
   * Ruler values in the current unit. `precise` is used for selection edges,
   * which do not land on round numbers.
   */
  private formatLabel(value: number, precise = false) {
    const { unitName } = this.options
    if (unitName === 'inch') return this.formatRulerValue(value, 2)
    if (unitName === 'mm' && precise) return String(Number(this.formatRulerValue(value, 1)))
    return this.formatRulerValue(value, 0)
  }

  private getRulerMetrics(zoom: number) {
    const pixelGap = this.getGap(zoom)
    const unitName = this.options.unitName

    if (unitName === 'mm') {
      const displayGap = this.getDisplayGap(pixelGap, [1, 2, 5, 10, 20, 50, 100], mm2px)
      return {
        gap: mm2px(displayGap),
        displayGap,
        toDisplay: px2mm,
        fromDisplay: mm2px,
      }
    }

    if (unitName === 'inch') {
      const displayGap = this.getDisplayGap(pixelGap, [0.1, 0.2, 0.5, 1, 2, 5, 10], inch2px)
      return {
        gap: inch2px(displayGap),
        displayGap,
        toDisplay: px2inch,
        fromDisplay: inch2px,
      }
    }

    return {
      gap: pixelGap,
      displayGap: pixelGap,
      toDisplay: (value: number) => value,
      fromDisplay: (value: number) => value,
    }
  }

  private getDisplayGap(pixelGap: number, candidates: number[], fromDisplay: (value: number) => number) {
    return candidates.find((candidate) => fromDisplay(candidate) >= pixelGap) ?? candidates[candidates.length - 1]
  }

  private formatRulerValue(value: number, decimals: number) {
    const normalized = Math.abs(value) < 1e-8 ? 0 : value
    const fixed = normalized.toFixed(decimals)
    // Small negatives round to "-0" / "-0.00"
    return Number(fixed) === 0 ? fixed.replace('-', '') : fixed
  }

  private getGap(zoom: number) {
    const zooms = [0.02, 0.03, 0.05, 0.1, 0.2, 0.5, 1, 2, 5]
    const gaps = [5000, 2500, 1000, 500, 200, 100, 50, 20, 10]

    let i = 0
    while (i < zooms.length && zooms[i] < zoom) {
      i++
    }

    return gaps[i - 1] || 10000
  }

  private calcObjectRect() {
    const activeObjects = this.canvas.getActiveObjects()
    if (activeObjects.length === 0) {
      this.objectRect = undefined
      return
    }
    if (activeObjects[0].name.toLowerCase() === ElementNames.REFERENCELINE) {
      this.objectRect = undefined
      return
    }
    const allRect = activeObjects.reduce((rects, obj) => {
      const rect: HighlightRect = obj.getBoundingRect()
      rects.push(rect)
      return rects
    }, [] as HighlightRect[])
    if (allRect.length === 0) return
    this.objectRect = {
      x: this.mergeLines(allRect, true),
      y: this.mergeLines(allRect, false),
    }
  }

  private mergeLines(rect: Rect[], isHorizontal: boolean) {
    const axis = isHorizontal ? 'left' : 'top'
    const length = isHorizontal ? 'width' : 'height'
    // Sort by axis value first
    rect.sort((a, b) => a[axis] - b[axis])
    const mergedLines = []
    let currentLine = Object.assign({}, rect[0])
    for (let i = 1; i < rect.length; i++) {
      const line = Object.assign({}, rect[i])
      if (currentLine[axis] + currentLine[length] >= line[axis]) {
        // Current line segment intersects with the next, merge width
        currentLine[length] =
          Math.max(currentLine[axis] + currentLine[length], line[axis] + line[length]) -
          currentLine[axis]
      } else {
        // Current line segment does not intersect with the next, add current to results and update to next
        mergedLines.push(currentLine)
        currentLine = Object.assign({}, line)
      }
    }
    // Add to array
    mergedLines.push(currentLine)
    return mergedLines
  }

  public dispose(): void {
    super.dispose()
    this.showGrid = false
    this.enabled = false
    this.backdropBuffers = []
  }
}
