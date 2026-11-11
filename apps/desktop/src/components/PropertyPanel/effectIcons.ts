import { h, type Component } from 'vue'
import type { ImageEffectType } from '@/types/imageEffects'
import { makeIcon } from './icons'

/**
 * One icon per image effect, drawn for the sidebar on lucide's 24px grid with
 * the same stroke conventions as the rest of the set. Filled marks are the
 * effect's own shape: pixel blocks, a cut-apart piece, a half-tone dot ...
 */

const rect = (x: number, y: number, width: number, height: number, extra: Record<string, unknown> = {}) =>
  h('rect', { x, y, width, height, ...extra })
const path = (d: string, extra: Record<string, unknown> = {}) => h('path', { d, ...extra })
const circle = (cx: number, cy: number, r: number, extra: Record<string, unknown> = {}) =>
  h('circle', { cx, cy, r, ...extra })
const solid = { fill: 'currentColor', stroke: 'none' }

/** A frame split into pixel blocks, two of them filled */
export const PixelizeIcon = makeIcon('PixelizeIcon', () => [
  rect(3, 3, 18, 18, { rx: 2 }),
  rect(3, 3, 9, 9, { ...solid, 'fill-opacity': 0.35 }),
  rect(12, 12, 9, 9, { ...solid, 'fill-opacity': 0.35 }),
])

/** Spokes and rings, like a radial grid */
export const RadialPixelIcon = makeIcon('RadialPixelIcon', () => [
  circle(12, 12, 9),
  circle(12, 12, 4.5),
  path('M12 3v18M3 12h18M5.6 5.6l12.8 12.8M18.4 5.6 5.6 18.4'),
])

/** Two pieces of the frame, pulled apart along a cut */
export const CrossCutIcon = makeIcon('CrossCutIcon', () => [
  rect(3, 3, 8, 8, { rx: 1 }),
  rect(13, 13, 8, 8, { rx: 1 }),
  rect(3, 3, 18, 18, { rx: 2, 'stroke-dasharray': '2 2', 'stroke-opacity': 0.4 }),
])

/** Three wavy lines, like liquid */
export const LiquidIcon = makeIcon('LiquidIcon', () => [
  path('M3 8c2.5-2.5 4.5-2.5 6 0s3.5 2.5 6 0 3.5-2.5 6 0'),
  path('M3 13c2.5-2.5 4.5-2.5 6 0s3.5 2.5 6 0 3.5-2.5 6 0'),
  path('M3 18c2.5-2.5 4.5-2.5 6 0s3.5 2.5 6 0 3.5-2.5 6 0'),
])

/** A dashed outline around a solid shape */
export const OutlinerIcon = makeIcon('OutlinerIcon', () => [
  rect(3, 3, 18, 18, { rx: 4, 'stroke-dasharray': '3 2' }),
  circle(12, 12, 4),
])

/** A grid of dots */
export const DotPatternIcon = makeIcon('DotPatternIcon', () => [
  circle(6, 6, 1.6, solid),
  circle(12, 6, 1.6, solid),
  circle(18, 6, 1.6, solid),
  circle(6, 12, 1.6, solid),
  circle(12, 12, 1.6, solid),
  circle(18, 12, 1.6, solid),
  circle(6, 18, 1.6, solid),
  circle(12, 18, 1.6, solid),
  circle(18, 18, 1.6, solid),
])

/** A staircase of flat tones */
export const PosterizeIcon = makeIcon('PosterizeIcon', () => [
  path('M3 21V17H7V13H11V9H15V5H21V21Z', { fill: 'currentColor', 'fill-opacity': 0.25 }),
  path('M3 21V17H7V13H11V9H15V5H21'),
])

/** A TV set with an antenna and glitch bars */
export const TvGlitchIcon = makeIcon('TvGlitchIcon', () => [
  rect(3, 6, 18, 14, { rx: 2 }),
  path('M8 3l4 3 4-3'),
  path('M7 11h5M14 14h3M7 17h6'),
])

/** Dots that shrink along a diagonal, like a half-tone print */
export const HalftoneIcon = makeIcon('HalftoneIcon', () => [
  circle(6, 6, 3.2, solid),
  circle(12, 12, 2.2, solid),
  circle(18, 18, 1.2, solid),
])

/** A shape and its reflection, split by a dashed axis */
export const MirrorIcon = makeIcon('MirrorIcon', () => [
  path('M10.5 6 4 18h6.5Z'),
  path('M13.5 6 20 18h-6.5Z'),
  path('M12 3v18', { 'stroke-dasharray': '2 2' }),
])

/** A frame with a soft center, the edges falling away */
export const VignetteIcon = makeIcon('VignetteIcon', () => [
  rect(3, 3, 18, 18, { rx: 2 }),
  circle(12, 12, 5, { ...solid, 'fill-opacity': 0.3 }),
  circle(12, 12, 8, { 'stroke-dasharray': '2 2' }),
])

/** A circle split into two tones */
export const DuotoneIcon = makeIcon('DuotoneIcon', () => [
  circle(12, 12, 8),
  path('M12 4a8 8 0 0 1 0 16Z', solid),
])

/** Three copies of a frame, each one offset, like color fringing */
export const RgbShiftIcon = makeIcon('RgbShiftIcon', () => [
  rect(3, 3, 12, 12, { rx: 1, 'stroke-opacity': 0.45 }),
  rect(6, 6, 12, 12, { rx: 1, 'stroke-opacity': 0.75 }),
  rect(9, 9, 12, 12, { rx: 1 }),
])

/** Horizontal streaks of decreasing length */
export const MotionBlurIcon = makeIcon('MotionBlurIcon', () => [
  path('M3 7h11M7 12h14M3 17h9'),
])

/** A frame crossed by scan lines */
export const ScanlinesIcon = makeIcon('ScanlinesIcon', () => [
  rect(3, 4, 18, 16, { rx: 2 }),
  path('M3 8h18M3 12h18M3 16h18'),
])

/** The icon of each image effect, by its type */
export const IMAGE_EFFECT_ICONS: Record<ImageEffectType, Component> = {
  pixelize: PixelizeIcon,
  radialPixel: RadialPixelIcon,
  crossCut: CrossCutIcon,
  liquid: LiquidIcon,
  outliner: OutlinerIcon,
  dotPattern: DotPatternIcon,
  posterize: PosterizeIcon,
  tvGlitch: TvGlitchIcon,
  halftone: HalftoneIcon,
  mirror: MirrorIcon,
  vignette: VignetteIcon,
  duotone: DuotoneIcon,
  rgbShift: RgbShiftIcon,
  motionBlur: MotionBlurIcon,
  scanlines: ScanlinesIcon,
}
