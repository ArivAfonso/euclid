import { inject, provide, type Component, type InjectionKey } from 'vue'
import {
  AlignCenter, AlignHorizontalSpaceAround, ArrowLeftRight, Blend, CaseSensitive, Contrast, Crop, Crosshair,
  Droplet, Droplets, FileText, FlipHorizontal2, Frame, Gauge, GitCommitHorizontal, Grid3x3, Highlighter, Image, Layers, List, Maximize,
  Minus, Move, MoveHorizontal, MoveVertical, PaintBucket, Palette, Play, RotateCw, Route,
  ScanLine, Scaling, Shapes, SlidersHorizontal, Sparkles, Spline, Square, SquareDashed,
  SquareRoundCorner, Sun, SwatchBook, Timer, Type, Underline, WandSparkles, Waves,
} from 'lucide-vue-next'
import { DropShadowIcon, LetterSpacingIcon, LineHeightIcon, StrokeWeightIcon } from './icons'

/**
 * The right sidebar puts a small icon before every field label (Opacity,
 * Corner radius, Padding ...), as its fields always had. Its major section
 * headers (Position, Layout, Fill ...) stay plain text. Rows look the icon up
 * from their label, so a panel only writes the label; an explicit `icon` prop
 * still wins.
 */
const LABEL_ICONS_KEY: InjectionKey<boolean> = Symbol('property-label-icons')

/** Provided by the right sidebar: the rows and fields below it draw their label icons */
export const provideLabelIcons = () => provide(LABEL_ICONS_KEY, true)
export const useLabelIcons = () => inject(LABEL_ICONS_KEY, false)

/** First match wins, so the specific wording goes before the general */
const RULES: [RegExp, Component][] = [
  [/opacity|alpha|transparen/i, Blend],
  [/corner/i, SquareRoundCorner],
  [/padding|margin|gap|inset|safe area|bleed/i, SquareDashed],
  [/angle|rotat|tilt|twist|skew/i, RotateCw],
  [/flip|mirror/i, FlipHorizontal2],
  [/letter|tracking|kerning|^spacing$/i, LetterSpacingIcon],
  [/line height|leading/i, LineHeightIcon],
  [/blur|soft|feather|diffus/i, Droplet],
  [/shadow/i, DropShadowIcon],
  [/saturat|vibrance/i, Droplets],
  [/bright|exposure|^highlights$/i, Sun],
  [/contrast/i, Contrast],
  [/pixelate/i, Grid3x3],
  [/scanline/i, ScanLine],
  [/wave|frequency|amplitude/i, Waves],
  [/warp|bend|distort|curve|arc/i, Spline],
  [/noise|grain|variance|effects?$/i, Sparkles],
  [/colou?rs?$|colou?r |^hue$|shift|palette|swatch|tint/i, Palette],
  [/fill|background|surface/i, PaintBucket],
  [/weight|thickness/i, StrokeWeightIcon],
  [/underline|overline|strike/i, Underline],
  [/border|edges/i, Square],
  [/dash|^cap$|join|miter|stroke|outline|^line/i, Minus],
  [/^highlight$/i, Highlighter],
  [/canvas|frame|mask/i, Frame],
  [/crop/i, Crop],
  [/^width$|^w$/i, MoveHorizontal],
  [/height/i, MoveVertical],
  [/point|handles?|^start|^end/i, Crosshair],
  [/offset|position|distance|^x$|^y$/i, Move],
  [/resizing/i, Scaling],
  [/size|scale|dimension|extrude|depth/i, Maximize],
  [/speed|duration|timing|recovery/i, Timer],
  [/autoplay|animation/i, Play],
  [/distribute/i, AlignHorizontalSpaceAround],
  [/align|justify/i, AlignCenter],
  [/^case$/i, CaseSensitive],
  [/path/i, Route],
  [/font|typography|^text|content/i, Type],
  [/list|indent/i, List],
  [/shape|marker/i, Shapes],
  [/^presets?$/i, SwatchBook],
  [/^stops$/i, GitCommitHorizontal],
  [/grid|cells?|columns|rows|cols|segments|slices|bars|rings|density|stops|presets?/i, Grid3x3],
  [/image/i, Image],
  [/filter/i, WandSparkles],
  [/format/i, FileText],
  [/layer order|layers?$/i, Layers],
  [/direction|side drag/i, ArrowLeftRight],
  [/strength|intensity|amount|threshold|level|limit/i, Gauge],
]

/** The icon for a field label, from what it says */
export const iconForLabel = (label: string): Component => {
  const match = RULES.find(([pattern]) => pattern.test(label))
  return match ? match[1] : SlidersHorizontal
}
