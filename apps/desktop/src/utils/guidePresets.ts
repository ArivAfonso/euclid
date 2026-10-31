/**
 * Guide layouts for static designs. Each layout takes the bounds it is applied
 * to (the artboard or the selection, in scene px) and returns the guides to
 * create, so the same functions drive both the guides and the panel previews.
 */

export type GuideAxis = 'horizontal' | 'vertical'

/** A horizontal guide sits at a y position, a vertical guide at an x position. */
export interface GuideSpec {
  axis: GuideAxis
  position: number
}

export interface GuideBounds {
  left: number
  top: number
  width: number
  height: number
}

export interface GridGuideOptions {
  columns: number
  rows: number
  /** Space between neighbouring columns / rows */
  gutter: number
  /** Inset of the whole grid from the bounds */
  margin: number
}

/** 1 / φ, the larger part of a golden-ratio split */
const GOLDEN = (Math.sqrt(5) - 1) / 2

const atFractions = (bounds: GuideBounds, fractions: number[]): GuideSpec[] => [
  ...fractions.map((fraction) => ({ axis: 'vertical' as const, position: bounds.left + bounds.width * fraction })),
  ...fractions.map((fraction) => ({ axis: 'horizontal' as const, position: bounds.top + bounds.height * fraction })),
]

/** Splits the bounds into `parts` equal sections on both axes. */
export const divideGuides = (bounds: GuideBounds, parts: number): GuideSpec[] => {
  const count = Math.max(0, Math.floor(parts) - 1)
  return atFractions(bounds, Array.from({ length: count }, (_, index) => (index + 1) / parts))
}

/** Golden-ratio sections on both axes (about 38.2% and 61.8%). */
export const goldenGuides = (bounds: GuideBounds): GuideSpec[] => atFractions(bounds, [1 - GOLDEN, GOLDEN])

/**
 * Guides inset from each edge. An axis whose insets would meet or cross gets
 * no guides.
 */
export const marginGuides = (bounds: GuideBounds, insetX: number, insetY = insetX): GuideSpec[] => {
  const guides: GuideSpec[] = []
  if (insetX > 0 && insetX * 2 < bounds.width) {
    guides.push(
      { axis: 'vertical', position: bounds.left + insetX },
      { axis: 'vertical', position: bounds.left + bounds.width - insetX },
    )
  }
  if (insetY > 0 && insetY * 2 < bounds.height) {
    guides.push(
      { axis: 'horizontal', position: bounds.top + insetY },
      { axis: 'horizontal', position: bounds.top + bounds.height - insetY },
    )
  }
  return guides
}

/** Margins as a percentage of the bounds' width and height. */
export const safeAreaGuides = (bounds: GuideBounds, percent: number): GuideSpec[] =>
  marginGuides(bounds, (bounds.width * percent) / 100, (bounds.height * percent) / 100)

/**
 * A layout grid made of guides: the bounds are inset by `margin`, then split
 * into equal columns and rows separated by `gutter`. Each gutter gets a guide
 * on both sides, or a single guide when there is no gutter.
 */
export const gridGuides = (bounds: GuideBounds, { columns, rows, gutter, margin }: GridGuideOptions): GuideSpec[] => {
  const safeGutter = Math.max(0, gutter)
  const safeMargin = Math.max(0, margin)

  const axisGuides = (axis: GuideAxis, start: number, size: number, count: number): GuideSpec[] => {
    const inner = size - safeMargin * 2
    if (inner <= 0) return []
    const positions = safeMargin > 0 ? [start + safeMargin, start + size - safeMargin] : []
    const cells = Math.floor(count)
    const cell = (inner - safeGutter * (cells - 1)) / cells
    if (cells >= 2 && cell > 0) {
      for (let index = 1; index < cells; index++) {
        const edge = start + safeMargin + index * cell + (index - 1) * safeGutter
        positions.push(edge)
        if (safeGutter > 0) positions.push(edge + safeGutter)
      }
    }
    return positions.map((position) => ({ axis, position }))
  }

  return [
    ...axisGuides('vertical', bounds.left, bounds.width, columns),
    ...axisGuides('horizontal', bounds.top, bounds.height, rows),
  ]
}

/** Guides on the edges of the bounds, optionally with its centre lines. */
export const outlineGuides = (bounds: GuideBounds, withCenter: boolean): GuideSpec[] =>
  atFractions(bounds, withCenter ? [0, 0.5, 1] : [0, 1])

/**
 * Drops guides that already exist, or repeat within the list, within
 * `tolerance` px on the same axis.
 */
export const withoutDuplicates = (guides: GuideSpec[], existing: GuideSpec[], tolerance = 0.5): GuideSpec[] => {
  const kept: GuideSpec[] = []
  const isTaken = (guide: GuideSpec) => (other: GuideSpec) =>
    other.axis === guide.axis && Math.abs(other.position - guide.position) <= tolerance
  guides.forEach((guide) => {
    if (existing.some(isTaken(guide)) || kept.some(isTaken(guide))) return
    kept.push(guide)
  })
  return kept
}

export interface GuidePreset {
  id: string
  label: string
  build: (bounds: GuideBounds) => GuideSpec[]
}

/** Equal divisions and the golden ratio, applied to both axes */
export const DIVIDE_PRESETS: GuidePreset[] = [
  { id: 'center', label: 'Center', build: (bounds) => divideGuides(bounds, 2) },
  { id: 'thirds', label: 'Thirds', build: (bounds) => divideGuides(bounds, 3) },
  { id: 'quarters', label: 'Quarters', build: (bounds) => divideGuides(bounds, 4) },
  { id: 'fifths', label: 'Fifths', build: (bounds) => divideGuides(bounds, 5) },
  { id: 'sixths', label: 'Sixths', build: (bounds) => divideGuides(bounds, 6) },
  { id: 'golden', label: 'Golden', build: goldenGuides },
]

/** Margin presets, in the unit currently shown in the editor */
export const MARGIN_PRESETS: Record<string, number[]> = {
  px: [16, 24, 32, 48, 64, 96],
  mm: [3, 5, 10, 15, 20, 25],
  inch: [0.125, 0.25, 0.5, 0.75, 1, 1.5],
}

/** Safe-area presets, as a percentage of the target size */
export const SAFE_AREA_PRESETS = [5, 10, 15, 20]
