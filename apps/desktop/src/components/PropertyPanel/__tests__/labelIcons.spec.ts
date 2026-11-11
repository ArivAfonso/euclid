import { describe, expect, it } from 'vitest'
import {
  Blend, Droplet, Maximize, Minus, Move, MoveHorizontal, PaintBucket, Palette, Route, SlidersHorizontal, Square,
  SquareDashed, SquareRoundCorner, Sun, Type,
} from 'lucide-vue-next'
import { iconForLabel } from '../labelIcons'
import { DropShadowIcon, LineHeightIcon, StrokeWeightIcon } from '../icons'

describe('iconForLabel', () => {
  it('gives the common labels their icons', () => {
    expect(iconForLabel('Opacity')).toBe(Blend)
    expect(iconForLabel('Corner radius')).toBe(SquareRoundCorner)
    expect(iconForLabel('Padding')).toBe(SquareDashed)
    expect(iconForLabel('Blur')).toBe(Droplet)
    expect(iconForLabel('Position')).toBe(Move)
    expect(iconForLabel('Width')).toBe(MoveHorizontal)
    expect(iconForLabel('Size')).toBe(Maximize)
    expect(iconForLabel('Typography')).toBe(Type)
  })

  it('reads the wording, not just the first word', () => {
    expect(iconForLabel('Fill & stroke')).toBe(PaintBucket)
    expect(iconForLabel('Stroke')).toBe(Minus)
    expect(iconForLabel('Border')).toBe(Square)
    expect(iconForLabel('Text color')).toBe(Palette)
    expect(iconForLabel('Color Levels')).toBe(Palette)
    expect(iconForLabel('Text path')).toBe(Route)
    expect(iconForLabel('Highlights')).toBe(Sun)
    expect(iconForLabel('Line height')).toBe(LineHeightIcon)
    expect(iconForLabel('Weight')).toBe(StrokeWeightIcon)
    expect(iconForLabel('Shadows')).toBe(DropShadowIcon)
  })

  it('falls back to a generic icon, so no label goes without one', () => {
    expect(iconForLabel('Zzz')).toBe(SlidersHorizontal)
    expect(iconForLabel('Mode')).toBe(SlidersHorizontal)
  })
})
