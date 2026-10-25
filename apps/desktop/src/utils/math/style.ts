import type { MathAlign, MathStyle, MathWeight } from './types'

export const DEFAULT_MATH_STYLE: MathStyle = {
  fontSize: 48,
  color: '#000000',
  weight: 0,
  display: true,
  align: 'center',
  lineSpacing: 1,
  background: '',
  radius: 0,
  padding: 8,
}

export const MATH_FONT_SIZE = { min: 4, max: 1000 }
export const MATH_LINE_SPACING = { min: 0.5, max: 3 }

/** Faux-bold stroke width per weight, in em of the base font size. */
const WEIGHT_STROKE = [0, 0.02, 0.04, 0.065]

export const weightStroke = (weight: number) => WEIGHT_STROKE[Math.max(0, Math.min(3, Math.round(weight)))] ?? 0

const ALIGNS: MathAlign[] = ['left', 'center', 'right']

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value))

const num = (value: unknown, fallback: number) => {
  const n = Number(value)
  return Number.isFinite(n) ? n : fallback
}

/** Fill in and clamp a style from anything (saved objects, partial updates). */
export const normalizeMathStyle = (style: Partial<MathStyle> = {}): MathStyle => ({
  fontSize: clamp(num(style.fontSize, DEFAULT_MATH_STYLE.fontSize), MATH_FONT_SIZE.min, MATH_FONT_SIZE.max),
  color: typeof style.color === 'string' && style.color ? style.color : DEFAULT_MATH_STYLE.color,
  weight: clamp(Math.round(num(style.weight, 0)), 0, 3) as MathWeight,
  display: style.display === undefined ? DEFAULT_MATH_STYLE.display : !!style.display,
  align: ALIGNS.includes(style.align as MathAlign) ? (style.align as MathAlign) : DEFAULT_MATH_STYLE.align,
  lineSpacing: clamp(num(style.lineSpacing, 1), MATH_LINE_SPACING.min, MATH_LINE_SPACING.max),
  background: typeof style.background === 'string' && style.background !== 'transparent' ? style.background : '',
  radius: Math.max(0, num(style.radius, 0)),
  padding: Math.max(0, num(style.padding, DEFAULT_MATH_STYLE.padding)),
})

/** The style as the flat `math*` properties a formula object stores. */
export const mathStyleToProps = (style: MathStyle) => ({
  mathFontSize: style.fontSize,
  mathColor: style.color,
  mathWeight: style.weight,
  mathDisplay: style.display,
  mathAlign: style.align,
  mathLineSpacing: style.lineSpacing,
  mathBackgroundColor: style.background,
  mathRadius: style.radius,
  mathPadding: style.padding,
})

export type MathStyleProps = ReturnType<typeof mathStyleToProps>

export const MATH_STYLE_PROPS = Object.keys(mathStyleToProps(DEFAULT_MATH_STYLE)) as (keyof MathStyleProps)[]

export const mathStyleFromProps = (props: Partial<MathStyleProps>): MathStyle => normalizeMathStyle({
  fontSize: props.mathFontSize,
  color: props.mathColor,
  weight: props.mathWeight,
  display: props.mathDisplay,
  align: props.mathAlign,
  lineSpacing: props.mathLineSpacing,
  background: props.mathBackgroundColor,
  radius: props.mathRadius,
  padding: props.mathPadding,
})

/** Style changes that need KaTeX to lay the formula out again (the rest only repaint). */
export const LAYOUT_KEYS: (keyof MathStyle)[] = ['display', 'align', 'lineSpacing']
