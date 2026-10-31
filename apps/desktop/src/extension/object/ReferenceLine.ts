import { Object as FabricObject, Line, classRegistry, Point, TPointerEventInfo, TPointerEvent } from "fabric"
import type { Canvas } from "fabric"
import { ReferenceLineProps } from "@/types/canvas"
import { FabricCanvas } from "@/app/fabricCanvas";
import type { GuideAxis, GuideSpec } from "@/utils/guidePresets"
import useGuideState from "@/hooks/useGuideState"

export class ReferenceLine extends Line {
  static type: string = 'ReferenceLine';
  public axis: string | undefined = ''

  constructor(point: number | [number, number, number, number], options: Partial<ReferenceLineProps> = {}) {
    // Set new point
    // point += 100
    const size = 999999
    let points = options.axis === 'horizontal' ? [-size, 0, size, 0] : [0, -size, 0, size]
    if (typeof point === 'object') {
      points = point
    }
    if (typeof point === 'number') {
      points = options.axis === 'horizontal' ? [-size, point, size, point] : [point, -size, point, size]
    }
    
    const isHorizontal = options.axis === 'horizontal'
    options[isHorizontal ? 'lockMovementX' : 'lockMovementY'] = true
    super(points as [number, number, number, number], options)
    this.axis = options.axis
    this.initEvent()
    this.hoverCursor = isHorizontal ? 'ns-resize' : 'ew-resize'
  }

  public initEvent() {
    const callback = () => {}

    this.on('mousedown:before', (e: TPointerEventInfo<TPointerEvent>) => {
      if (this.activeOn === 'down') {
        this.canvas?.setActiveObject(this, e.e);
      }
    });

    this.on('moving', (e: TPointerEventInfo<TPointerEvent>) => {
      if (this.isPointOnRuler(e.e)) {
        this.moveCursor = 'not-allowed';
      } 
      else {
        this.moveCursor = this.isHorizontal() ? 'ns-resize' : 'ew-resize';
      }
      this.canvas?.fire('referenceline:moving', {
        target: this,
        e: e.e,
      });
    });

    this.on('mouseup', (e: TPointerEventInfo<TPointerEvent>) => {
      if (this.isPointOnRuler(e.e)) {
        this.canvas?.remove(this);
        return;
      }
      this.moveCursor = this.isHorizontal() ? 'ns-resize' : 'ew-resize';
      this.selectable = false
      this.canvas?.fire('referenceline:mouseup', {
        target: this,
        e: e.e,
      });
      this.canvas?.fire('object:modified')
    });

    this.on('removed', () => {
      this.off('removed', callback);
      this.off('mousedown:before', callback);
      this.off('moving', callback);
      this.off('mouseup', callback);
      this.canvas?.fire('object:modified')
    });
  }

  isHorizontal() {
    return this.height === 0;
  }

  /** Scene y of a horizontal guide, scene x of a vertical one */
  getPosition() {
    return this.isHorizontal() ? this.top : this.left;
  }

  setPosition(position: number) {
    this.set(this.isHorizontal() ? { top: position } : { left: position });
    this.setCoords();
  }

  getBoundingRect(absolute?: boolean, calculate?: boolean) {
    this.canvas?.bringObjectToFront(this);
    const isHorizontal = this.isHorizontal();
    const rect = super.getBoundingRect()
    rect[isHorizontal ? 'top' : 'left'] += rect[isHorizontal ? 'height' : 'width'] / 2;
    rect[isHorizontal ? 'height' : 'width'] = 0;
    return rect;
  }

  isPointOnRuler(e: any) {
    const isHorizontal = this.isHorizontal();
    const fabricCanvas = this.canvas as FabricCanvas
    const hoveredRuler = fabricCanvas.rulerInstance?.getPointHover(new Point(e.offsetX, e.offsetY));
    if ((isHorizontal && hoveredRuler === 'horizontal') || (!isHorizontal && hoveredRuler === 'vertical')) {
      return hoveredRuler;
    }
    return false;
  }

  fire(eventName: any, options?: any) {
    super.fire(eventName, options)
  }

  async fromObject(options: any): Promise<Line> {
    const isHorizontal = options.height === 0;
    options.xy = isHorizontal ? options.y1 : options.x1;
    options.axis = isHorizontal ? 'horizontal' : 'vertical';
    return await FabricObject._fromObject(options.type, options);
  }
}

classRegistry.setClass(ReferenceLine, 'ReferenceLine')

/**
 * How every guide is drawn. Drawn normally rather than with the "difference"
 * blend, which would turn red into cyan on a white page.
 */
export const GUIDE_LOOK = {
  stroke: '#ef4444',
  fill: '#ef4444',
  globalCompositeOperation: 'source-over',
} as const

/**
 * Creates a guide with the standard look. `position` is the scene y of a
 * horizontal guide or the scene x of a vertical one.
 */
export const createReferenceLine = (position: number, axis: GuideAxis, options: Partial<ReferenceLineProps> = {}) => {
  return new ReferenceLine(position, {
    axis,
    name: 'ReferenceLine',
    hasControls: false,
    hasBorders: false,
    ...GUIDE_LOOK,
    originX: 'center',
    originY: 'center',
    padding: 4,
    ...options,
  });
}

export const getReferenceLines = (canvas: Canvas) => canvas.getObjects('ReferenceLine') as ReferenceLine[]

export const readGuides = (canvas: Canvas): GuideSpec[] => {
  return getReferenceLines(canvas).map((line) => ({
    axis: line.isHorizontal() ? 'horizontal' : 'vertical',
    position: line.getPosition(),
  }));
}

/** Applies the "Show Guides" / "Lock Guides" settings to every guide */
export const applyGuideState = (canvas: Canvas) => {
  const { guideObjectState } = useGuideState();
  getReferenceLines(canvas).forEach((line) => line.set({ ...GUIDE_LOOK, ...guideObjectState() }));
}

export const addGuide = (canvas: Canvas, { axis, position }: GuideSpec) => {
  const { guideObjectState } = useGuideState();
  const line = createReferenceLine(position, axis, guideObjectState());
  canvas.add(line);
  return line;
}

/** Swaps every guide on the canvas for `guides` (used by undo / redo) */
export const replaceGuides = (canvas: Canvas, guides: GuideSpec[]) => {
  canvas.remove(...getReferenceLines(canvas));
  guides.forEach((guide) => addGuide(canvas, guide));
}


