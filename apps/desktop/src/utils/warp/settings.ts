/**
 * Warp settings: the serializable description of how an element (text or
 * image) is bent in 2D, mapped onto a 3D surface and extruded.
 *
 * Everything is stored relative to the element's own box (normalized points,
 * percentages), so a warp survives resizing, font-size changes and undo/redo
 * unchanged.
 */

/** 2D envelope presets. */
export type WarpKind =
  | 'none'
  | 'circle'
  | 'distort'
  | 'angle'
  | 'arch'
  | 'rise'
  | 'wave'
  | 'flag'
  | 'arcUpper'
  | 'arcLower'
  | 'bulge'
  | 'inflate'
  | 'squeeze'
  | 'fisheye'
  | 'twist'
  | 'custom'

/** Surface the (warped) element is wrapped onto in 3D. */
export type WarpSurface = 'plane' | 'cylinder' | 'sphere'

export interface WarpSettings {
  kind: WarpKind
  /** Strength of the envelope, -100…100; the sign flips its direction. */
  bend: number
  /** Taper: one side taller than the other, -100…100. */
  horizontal: number
  /** Taper: top wider or narrower than the bottom, -100…100. */
  vertical: number
  /** Periods across the width (wave, flag). */
  frequency: number
  /** Distort: quad corners tl, tr, br, bl as normalized x, y pairs (0…1 is the box). */
  corners?: number[]
  /** Custom: 4×4 Bézier control net, rows from the top, normalized x, y pairs. */
  points?: number[]

  surface: WarpSurface
  /** How far the cylinder / sphere wraps around, 0…100. */
  curvature: number
  /** Tilt around the horizontal axis in degrees (positive: top leans away). */
  rotateX: number
  /** Turn around the vertical axis in degrees (positive: right side leans away). */
  rotateY: number
  /** 0 = orthographic, 100 = strong vanishing. */
  perspective: number
  /** How much surfaces darken as they turn from the light, 0…100. */
  shading: number

  /** Extrusion length, % of the shorter side of the box (0 = off). */
  depth: number
  /** Extrusion direction in degrees (0 → right, 90 → down). */
  depthAngle: number
  depthColor: string
}

export const WARP_DEFAULTS: Readonly<WarpSettings> = Object.freeze({
  kind: 'none',
  bend: 0,
  horizontal: 0,
  vertical: 0,
  frequency: 1,
  surface: 'plane',
  curvature: 50,
  rotateX: 0,
  rotateY: 0,
  perspective: 40,
  shading: 0,
  depth: 0,
  depthAngle: 45,
  depthColor: '#1f2937',
})

/** Identity quad: tl, tr, br, bl. */
export const DEFAULT_CORNERS: readonly number[] = Object.freeze([0, 0, 1, 0, 1, 1, 0, 1])

/** Identity 4×4 Bézier net (evaluates to the unwarped box). */
export const DEFAULT_POINTS: readonly number[] = Object.freeze(
  Array.from({ length: 16 }, (_, i) => [(i % 4) / 3, Math.floor(i / 4) / 3]).flat(),
)

export interface WarpPresetInfo {
  kind: WarpKind
  label: string
  /** Settings applied when the preset is picked. */
  defaults: Partial<WarpSettings>
  /** Which sliders make sense for the preset. */
  bend: boolean
  frequency: boolean
  /** Edited with on-canvas handles. */
  handles: boolean
}

const preset = (
  kind: WarpKind,
  label: string,
  defaults: Partial<WarpSettings>,
  options: Partial<Pick<WarpPresetInfo, 'bend' | 'frequency' | 'handles'>> = {},
): WarpPresetInfo => ({ kind, label, defaults, bend: true, frequency: false, handles: false, ...options })

/** Preset catalog, in the order the panel shows them. */
export const WARP_PRESETS: readonly WarpPresetInfo[] = [
  preset('none', 'None', {}, { bend: false }),
  preset('circle', 'Circle', { bend: 100 }),
  preset('distort', 'Distort', { corners: [0, 0.14, 1, 0, 1, 1, 0, 0.86] }, { bend: false, handles: true }),
  preset('angle', 'Angle', { bend: 30 }),
  preset('arch', 'Arch', { bend: 50 }),
  preset('rise', 'Rise', { bend: 50 }),
  preset('wave', 'Wave', { bend: 40, frequency: 1 }, { frequency: true }),
  preset('flag', 'Flag', { bend: 40, frequency: 1 }, { frequency: true }),
  preset('arcUpper', 'Arc Up', { bend: 50 }),
  preset('arcLower', 'Arc Down', { bend: 50 }),
  preset('bulge', 'Bulge', { bend: 50 }),
  preset('inflate', 'Inflate', { bend: 50 }),
  preset('squeeze', 'Squeeze', { bend: 50 }),
  preset('fisheye', 'Fisheye', { bend: 60 }),
  preset('twist', 'Twist', { bend: 40 }),
  preset('custom', 'Custom', {}, { bend: false, handles: true }),
]

export const getWarpPreset = (kind: WarpKind): WarpPresetInfo =>
  WARP_PRESETS.find((item) => item.kind === kind) ?? WARP_PRESETS[0]

export interface Warp3DPreset {
  id: string
  label: string
  settings: Partial<WarpSettings>
}

/** One-click 3D looks; they only touch the 3D fields. */
export const WARP_3D_PRESETS: readonly Warp3DPreset[] = [
  { id: 'flat', label: 'Flat', settings: { surface: 'plane', rotateX: 0, rotateY: 0, shading: 0 } },
  { id: 'turnLeft', label: 'Turn Left', settings: { surface: 'plane', rotateX: 0, rotateY: 35, perspective: 45, shading: 20 } },
  { id: 'turnRight', label: 'Turn Right', settings: { surface: 'plane', rotateX: 0, rotateY: -35, perspective: 45, shading: 20 } },
  { id: 'floor', label: 'Floor', settings: { surface: 'plane', rotateX: 55, rotateY: 0, perspective: 70, shading: 0 } },
  { id: 'tiltUp', label: 'Tilt Up', settings: { surface: 'plane', rotateX: -35, rotateY: 0, perspective: 50, shading: 15 } },
  { id: 'can', label: 'Can', settings: { surface: 'cylinder', curvature: 45, rotateX: 10, rotateY: 0, perspective: 30, shading: 45 } },
  { id: 'globe', label: 'Globe', settings: { surface: 'sphere', curvature: 70, rotateX: 0, rotateY: 0, perspective: 25, shading: 50 } },
  { id: 'tunnel', label: 'Tunnel', settings: { surface: 'cylinder', curvature: 60, rotateX: 0, rotateY: 0, perspective: 60, shading: 30 } },
]

const WARP_KINDS = new Set<WarpKind>(WARP_PRESETS.map((item) => item.kind))
const SURFACES = new Set<WarpSurface>(['plane', 'cylinder', 'sphere'])

const finite = (value: unknown, fallback: number) =>
  typeof value === 'number' && Number.isFinite(value) ? value : fallback

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value))

const numberList = (value: unknown, length: number): number[] | undefined => {
  if (!Array.isArray(value) || value.length !== length) return undefined
  return value.every((item) => typeof item === 'number' && Number.isFinite(item)) ? [...value] : undefined
}

/** Fill in defaults and clamp a (possibly partial or hand-edited) warp. */
export const normalizeWarp = (input?: Partial<WarpSettings> | null): WarpSettings => {
  const source = input ?? {}
  const kind = WARP_KINDS.has(source.kind as WarpKind) ? (source.kind as WarpKind) : 'none'
  const surface = SURFACES.has(source.surface as WarpSurface) ? (source.surface as WarpSurface) : WARP_DEFAULTS.surface
  const warp: WarpSettings = {
    kind,
    bend: clamp(finite(source.bend, WARP_DEFAULTS.bend), -100, 100),
    horizontal: clamp(finite(source.horizontal, WARP_DEFAULTS.horizontal), -100, 100),
    vertical: clamp(finite(source.vertical, WARP_DEFAULTS.vertical), -100, 100),
    frequency: clamp(finite(source.frequency, WARP_DEFAULTS.frequency), 0.25, 8),
    surface,
    curvature: clamp(finite(source.curvature, WARP_DEFAULTS.curvature), 0, 100),
    rotateX: clamp(finite(source.rotateX, WARP_DEFAULTS.rotateX), -85, 85),
    rotateY: clamp(finite(source.rotateY, WARP_DEFAULTS.rotateY), -180, 180),
    perspective: clamp(finite(source.perspective, WARP_DEFAULTS.perspective), 0, 100),
    shading: clamp(finite(source.shading, WARP_DEFAULTS.shading), 0, 100),
    depth: clamp(finite(source.depth, WARP_DEFAULTS.depth), 0, 100),
    depthAngle: finite(source.depthAngle, WARP_DEFAULTS.depthAngle),
    depthColor: typeof source.depthColor === 'string' && source.depthColor ? source.depthColor : WARP_DEFAULTS.depthColor,
  }
  const corners = numberList(source.corners, 8)
  if (corners) warp.corners = corners
  const points = numberList(source.points, 32)
  if (points) warp.points = points
  return warp
}

const sameList = (a: readonly number[] | undefined, b: readonly number[]) =>
  !a || a.every((value, i) => Math.abs(value - b[i]) < 1e-6)

/** The 2D envelope leaves the box as it is. */
export const isEnvelopeIdentity = (warp: WarpSettings): boolean => {
  const tapered = warp.horizontal !== 0 || warp.vertical !== 0
  switch (warp.kind) {
    case 'none':
      return !tapered
    case 'distort':
      return !tapered && sameList(warp.corners, DEFAULT_CORNERS)
    case 'custom':
      return !tapered && sameList(warp.points, DEFAULT_POINTS)
    default:
      return !tapered && warp.bend === 0
  }
}

export const has3D = (warp: WarpSettings): boolean =>
  warp.rotateX !== 0 || warp.rotateY !== 0 || (warp.surface !== 'plane' && warp.curvature > 0)

export const hasDepth = (warp: WarpSettings): boolean => warp.depth > 0

/** Anything to render differently from the plain element. */
export const isWarpActive = (warp?: WarpSettings | null): warp is WarpSettings =>
  !!warp && (!isEnvelopeIdentity(warp) || has3D(warp) || hasDepth(warp))

/** Settings after picking a 2D preset (3D and extrusion are kept). */
export const applyWarpPreset = (warp: WarpSettings | undefined, kind: WarpKind): WarpSettings => {
  const base = normalizeWarp(warp)
  const info = getWarpPreset(kind)
  const next: WarpSettings = {
    ...base,
    kind,
    bend: 0,
    horizontal: 0,
    vertical: 0,
    frequency: WARP_DEFAULTS.frequency,
    ...info.defaults,
  }
  if (kind !== 'distort') delete next.corners
  else next.corners = [...(info.defaults.corners ?? DEFAULT_CORNERS)]
  if (kind !== 'custom') delete next.points
  return next
}

/** Settings after picking a one-click 3D look (the 2D envelope is kept). */
export const applyWarp3DPreset = (warp: WarpSettings | undefined, id: string): WarpSettings => {
  const base = normalizeWarp(warp)
  const look = WARP_3D_PRESETS.find((item) => item.id === id)
  return look ? normalizeWarp({ ...base, ...look.settings }) : base
}

export const cloneWarp = (warp: WarpSettings): WarpSettings => normalizeWarp(JSON.parse(JSON.stringify(warp)))
