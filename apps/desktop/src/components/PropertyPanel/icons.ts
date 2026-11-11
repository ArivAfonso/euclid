import { defineComponent, h, type VNode } from 'vue'

/**
 * Small property icons lucide doesn't have, drawn on lucide's 24px grid with
 * the same stroke conventions so they sit with the rest of the set.
 */
export const makeIcon = (name: string, children: () => VNode[]) =>
  defineComponent({
    name,
    setup(_, { attrs }) {
      return () => h('svg', {
        xmlns: 'http://www.w3.org/2000/svg',
        width: 24,
        height: 24,
        viewBox: '0 0 24 24',
        fill: 'none',
        stroke: 'currentColor',
        'stroke-width': 2,
        'stroke-linecap': 'round',
        'stroke-linejoin': 'round',
        'aria-hidden': 'true',
        ...attrs,
      }, children())
    },
  })

/** An angle (rotation) */
export const AngleIcon = makeIcon('AngleIcon', () => [
  h('path', { d: 'M4 19h16' }),
  h('path', { d: 'M4 19 15 5' }),
  h('path', { d: 'M11.5 19a7.5 7.5 0 0 0-2.2-5.3' }),
])

/** Lines of growing weight (stroke width) */
export const StrokeWeightIcon = makeIcon('StrokeWeightIcon', () => [
  h('path', { d: 'M4 5.5h16', 'stroke-width': 1.25 }),
  h('path', { d: 'M4 11.5h16', 'stroke-width': 2.25 }),
  h('path', { d: 'M4 18h16', 'stroke-width': 3.5 }),
])

/** An "A" between two bars (letter spacing) */
export const LetterSpacingIcon = makeIcon('LetterSpacingIcon', () => [
  h('path', { d: 'M3 4v16' }),
  h('path', { d: 'M21 4v16' }),
  h('path', { d: 'm8 17 4-10 4 10' }),
  h('path', { d: 'M9.5 13.5h5' }),
])

/** An "A" between two rules (line height) */
export const LineHeightIcon = makeIcon('LineHeightIcon', () => [
  h('path', { d: 'M4 3h16' }),
  h('path', { d: 'M4 21h16' }),
  h('path', { d: 'm8 17 4-10 4 10' }),
  h('path', { d: 'M9.5 13.5h5' }),
])

/** A half-filled circle (opacity) */
export const OpacityIcon = makeIcon('OpacityIcon', () => [
  h('circle', { cx: 12, cy: 12, r: 8.5 }),
  h('path', { d: 'M12 3.5a8.5 8.5 0 0 1 0 17Z', fill: 'currentColor', stroke: 'none' }),
])

/** A soft dot (blur) */
export const BlurIcon = makeIcon('BlurIcon', () => [
  h('circle', { cx: 12, cy: 12, r: 3.5, fill: 'currentColor', stroke: 'none' }),
  h('circle', { cx: 12, cy: 12, r: 8.5, 'stroke-dasharray': '2 3' }),
])

/**
 * A thick right-angle corner as a filled shape (5 units thick, arms 16 long),
 * so the join shows at 16px: a stroked corner is too thin there for sharp,
 * round and cut to read apart. Only the outer corner changes; the inside
 * follows it, so the line keeps one thickness all the way round.
 */
const joinCorner = (d: string) => () => [h('path', { d, fill: 'currentColor', stroke: 'none' })]

/** Sharp corner (miter join) */
export const JoinMiterIcon = makeIcon('JoinMiterIcon', joinCorner('M4 4h16v5H9v11H4Z'))

/** Rounded corner (round join): the outer arc (r 7) and the inner one (r 2) share a centre */
export const JoinRoundIcon = makeIcon('JoinRoundIcon', joinCorner('M4 20V11a7 7 0 0 1 7-7h9v5h-9a2 2 0 0 0-2 2v9Z'))

/** Cut corner (bevel join): a 45° cut, with the inside cut parallel to it */
export const JoinBevelIcon = makeIcon('JoinBevelIcon', joinCorner('M4 20V10l6-6h10v5h-7.93L9 12.07V20Z'))

/** A thick line ending flat at its end point (butt cap); the thin guide marks the end */
const capEnd = (cap: 'butt' | 'square' | 'round') => () => [
  h('path', { d: 'M3 12h11', 'stroke-width': 7, 'stroke-linecap': cap, 'stroke-opacity': 0.9 }),
  h('path', { d: 'M14 6v12', 'stroke-width': 1, 'stroke-dasharray': '1.5 1.5' }),
]

/** Flat end (butt cap) */
export const CapButtIcon = makeIcon('CapButtIcon', capEnd('butt'))

/** Squared end, past the end point (square cap) */
export const CapSquareIcon = makeIcon('CapSquareIcon', capEnd('square'))

/** Rounded end (round cap) */
export const CapRoundIcon = makeIcon('CapRoundIcon', capEnd('round'))

/** One rounded corner (corner radius) */
export const CornerRadiusIcon = makeIcon('CornerRadiusIcon', () => [
  h('path', { d: 'M5 19v-7a7 7 0 0 1 7-7h7' }),
])

/** Four separate corners (set each corner on its own) */
export const IndependentCornersIcon = makeIcon('IndependentCornersIcon', () => [
  h('path', { d: 'M4 9V6a2 2 0 0 1 2-2h3' }),
  h('path', { d: 'M15 4h3a2 2 0 0 1 2 2v3' }),
  h('path', { d: 'M20 15v3a2 2 0 0 1-2 2h-3' }),
  h('path', { d: 'M9 20H6a2 2 0 0 1-2-2v-3' }),
])

/** A square with a soft offset shadow (drop shadow) */
export const DropShadowIcon = makeIcon('DropShadowIcon', () => [
  h('rect', { x: 8, y: 8, width: 12, height: 12, rx: 2, fill: 'currentColor', stroke: 'none', 'fill-opacity': 0.25 }),
  h('rect', { x: 4, y: 4, width: 12, height: 12, rx: 2 }),
])

/** A fully filled rounded square (solid fill) */
export const SolidFillIcon = makeIcon('SolidFillIcon', () => [
  h('rect', { x: 3, y: 3, width: 18, height: 18, rx: 3.5, fill: 'currentColor' }),
])

/**
 * A square with a dithered fade from solid to dots (gradient fill). A filled
 * glyph (Material's "gradient"), so its paths take no stroke.
 */
export const GradientFillIcon = makeIcon('GradientFillIcon', () => [
  h('path', {
    fill: 'currentColor',
    stroke: 'none',
    d: 'M19 3H5c-1.1 0-2 .9-2 2v14c0 1.1.9 2 2 2h14c1.1 0 2-.9 2-2V5c0-1.1-.9-2-2-2m-7 16v-2h-2v2H8v-2h2v-2H8v-2h2v-2H8V9h2V7H8V5h2v2h2V5h7v14z',
  }),
  h('path', {
    fill: 'currentColor',
    stroke: 'none',
    d: 'M10 9h2v2h-2zm2.5 2.5h1v1h-1zm0-4h1v1h-1zm0 8h1v1h-1zM10 13h2v2h-2zm4.5-7.5h1v1h-1zm0 4h1v1h-1zm0 4h1v1h-1zm0 4h1v1h-1z',
  }),
])
