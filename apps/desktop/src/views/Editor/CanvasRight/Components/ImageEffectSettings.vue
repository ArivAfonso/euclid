<template>
  <!--
    The settings of one image effect (pixelize, halftone ...), as label-left
    rows for its settings popover. Values change live on the effect object;
    `commit` asks for the image to be re-processed.
  -->
  <div class="space-y-2">
    <PropRow label="Intensity">
      <PropSlider :model-value="effect.intensity" :min="0" :max="100" :step="1" suffix="%" @update:model-value="(val) => (effect.intensity = val)" @commit="emit('commit')" />
    </PropRow>
    <div v-if="effect.type === 'pixelize'" class="space-y-2">
      <PropRow label="Block Size">
        <PropSlider :model-value="(effect as PixelizeEffect).blockSize" :min="2" :max="50" :step="1" suffix="px" @update:model-value="(val) => ((effect as PixelizeEffect).blockSize = val)" @commit="emit('commit')" />
      </PropRow>
    </div>

    <div v-if="effect.type === 'radialPixel'" class="space-y-2">
      <PropRow label="Segments">
        <PropSlider :model-value="(effect as RadialPixelEffect).segments" :min="4" :max="64" :step="1" @update:model-value="(val) => ((effect as RadialPixelEffect).segments = val)" @commit="emit('commit')" />
      </PropRow>
      <PropRow label="Rings">
        <PropSlider :model-value="(effect as RadialPixelEffect).rings" :min="4" :max="32" :step="1" @update:model-value="(val) => ((effect as RadialPixelEffect).rings = val)" @commit="emit('commit')" />
      </PropRow>
    </div>

    <div v-if="effect.type === 'crossCut'" class="space-y-2">
      <PropRow label="Slices">
        <PropSlider :model-value="(effect as CrossCutEffect).slices" :min="2" :max="20" :step="1" @update:model-value="(val) => ((effect as CrossCutEffect).slices = val)" @commit="emit('commit')" />
      </PropRow>
      <PropRow label="Offset">
        <PropSlider :model-value="(effect as CrossCutEffect).offset" :min="0" :max="100" :step="1" suffix="%" @update:model-value="(val) => ((effect as CrossCutEffect).offset = val)" @commit="emit('commit')" />
      </PropRow>
      <PropRow label="Direction">
        <PropSelect :model-value="(effect as CrossCutEffect).direction" :options="[{ label: 'Horizontal', value: 'horizontal' }, { label: 'Vertical', value: 'vertical' }, { label: 'Both', value: 'both' }]" @update:model-value="(value) => { (effect as CrossCutEffect).direction = value as any; emit('commit') }" />
      </PropRow>
    </div>

    <div v-if="effect.type === 'liquid'" class="space-y-2">
      <PropRow label="Amplitude">
        <PropSlider :model-value="(effect as LiquidEffect).amplitude" :min="0" :max="100" :step="1" @update:model-value="(val) => ((effect as LiquidEffect).amplitude = val)" @commit="emit('commit')" />
      </PropRow>
      <PropRow label="Frequency">
        <PropSlider :model-value="(effect as LiquidEffect).frequency" :min="1" :max="20" :step="1" @update:model-value="(val) => ((effect as LiquidEffect).frequency = val)" @commit="emit('commit')" />
      </PropRow>
    </div>

    <div v-if="effect.type === 'posterize'" class="space-y-2">
      <PropRow label="Color Levels">
        <PropSlider :model-value="(effect as PosterizeEffect).levels" :min="2" :max="16" :step="1" @update:model-value="(val) => ((effect as PosterizeEffect).levels = val)" @commit="emit('commit')" />
      </PropRow>
    </div>

    <div v-if="effect.type === 'tvGlitch'" class="space-y-2">
      <PropRow label="Distortion">
        <PropSlider :model-value="(effect as TvGlitchEffect).distortion" :min="0" :max="100" :step="1" suffix="%" @update:model-value="(val) => ((effect as TvGlitchEffect).distortion = val)" @commit="emit('commit')" />
      </PropRow>
      <PropRow label="Color Shift">
        <PropSlider :model-value="(effect as TvGlitchEffect).colorShift" :min="0" :max="50" :step="1" suffix="px" @update:model-value="(val) => ((effect as TvGlitchEffect).colorShift = val)" @commit="emit('commit')" />
      </PropRow>
      <PropRow label="Noise">
        <PropSlider :model-value="(effect as TvGlitchEffect).noise" :min="0" :max="100" :step="1" suffix="%" @update:model-value="(val) => ((effect as TvGlitchEffect).noise = val)" @commit="emit('commit')" />
      </PropRow>
      <PropRow label="Scanlines">
        <Checkbox :id="`scanlines-${effect.type}`" v-model:checked="(effect as TvGlitchEffect).scanlines" @update:checked="() => emit('commit')" />
      </PropRow>
    </div>

    <div v-if="effect.type === 'dotPattern'" class="space-y-2">
      <PropRow label="Dot Size">
        <PropSlider :model-value="(effect as DotPatternEffect).dotSize" :min="1" :max="20" :step="1" suffix="px" @update:model-value="(val) => ((effect as DotPatternEffect).dotSize = val)" @commit="emit('commit')" />
      </PropRow>
      <PropRow label="Spacing">
        <PropSlider :model-value="(effect as DotPatternEffect).spacing" :min="1" :max="20" :step="1" suffix="px" @update:model-value="(val) => ((effect as DotPatternEffect).spacing = val)" @commit="emit('commit')" />
      </PropRow>
      <PropRow label="Shape">
        <PropSelect :model-value="(effect as DotPatternEffect).shape" :options="[{ label: 'Circle', value: 'circle' }, { label: 'Square', value: 'square' }, { label: 'Diamond', value: 'diamond' }]" @update:model-value="(value) => { (effect as DotPatternEffect).shape = value as any; emit('commit') }" />
      </PropRow>
    </div>

    <div v-if="effect.type === 'halftone'" class="space-y-2">
      <PropRow label="Dot Size">
        <PropSlider :model-value="(effect as HalftoneEffect).dotSize" :min="1" :max="20" :step="1" suffix="px" @update:model-value="(val) => ((effect as HalftoneEffect).dotSize = val)" @commit="emit('commit')" />
      </PropRow>
      <PropRow label="Angle">
        <PropSlider :model-value="(effect as HalftoneEffect).angle" :min="0" :max="180" :step="1" suffix="°" @update:model-value="(val) => ((effect as HalftoneEffect).angle = val)" @commit="emit('commit')" />
      </PropRow>
      <PropRow label="Shape">
        <PropSelect :model-value="(effect as HalftoneEffect).shape" :options="[{ label: 'Circle', value: 'circle' }, { label: 'Ellipse', value: 'ellipse' }, { label: 'Square', value: 'square' }, { label: 'Line', value: 'line' }]" @update:model-value="(value) => { (effect as HalftoneEffect).shape = value as any; emit('commit') }" />
      </PropRow>
    </div>

    <div v-if="effect.type === 'mirror'" class="space-y-2">
      <PropRow label="Axis">
        <PropSelect :model-value="(effect as MirrorEffect).axis" :options="[{ label: 'Horizontal', value: 'horizontal' }, { label: 'Vertical', value: 'vertical' }, { label: 'Both', value: 'both' }, { label: 'Quad', value: 'quad' }]" @update:model-value="(value) => { (effect as MirrorEffect).axis = value as any; emit('commit') }" />
      </PropRow>
    </div>

    <div v-if="effect.type === 'vignette'" class="space-y-2">
      <PropRow label="Size">
        <PropSlider :model-value="(effect as VignetteEffect).size" :min="0" :max="100" :step="1" suffix="%" @update:model-value="(val) => ((effect as VignetteEffect).size = val)" @commit="emit('commit')" />
      </PropRow>
      <PropRow label="Softness">
        <PropSlider :model-value="(effect as VignetteEffect).softness" :min="0" :max="100" :step="1" suffix="%" @update:model-value="(val) => ((effect as VignetteEffect).softness = val)" @commit="emit('commit')" />
      </PropRow>
    </div>

    <div v-if="effect.type === 'duotone'" class="space-y-2">
      <PropRow label="Shadows">
        <PropColor label="Shadow color" :model-value="(effect as DuotoneEffect).shadowColor" @update:model-value="(val) => { (effect as DuotoneEffect).shadowColor = val; emit('commit') }" />
      </PropRow>
      <PropRow label="Highlights">
        <PropColor label="Highlight color" :model-value="(effect as DuotoneEffect).highlightColor" @update:model-value="(val) => { (effect as DuotoneEffect).highlightColor = val; emit('commit') }" />
      </PropRow>
    </div>

    <div v-if="effect.type === 'rgbShift'" class="space-y-2">
      <PropRow label="Amount">
        <PropSlider :model-value="(effect as RgbShiftEffect).amount" :min="0" :max="50" :step="1" suffix="px" @update:model-value="(val) => ((effect as RgbShiftEffect).amount = val)" @commit="emit('commit')" />
      </PropRow>
      <PropRow label="Angle">
        <PropSlider :model-value="(effect as RgbShiftEffect).angle" :min="0" :max="360" :step="1" suffix="°" @update:model-value="(val) => ((effect as RgbShiftEffect).angle = val)" @commit="emit('commit')" />
      </PropRow>
    </div>

    <div v-if="effect.type === 'motionBlur'" class="space-y-2">
      <PropRow label="Distance">
        <PropSlider :model-value="(effect as MotionBlurEffect).distance" :min="1" :max="40" :step="1" suffix="px" @update:model-value="(val) => ((effect as MotionBlurEffect).distance = val)" @commit="emit('commit')" />
      </PropRow>
      <PropRow label="Angle">
        <PropSlider :model-value="(effect as MotionBlurEffect).angle" :min="0" :max="360" :step="1" suffix="°" @update:model-value="(val) => ((effect as MotionBlurEffect).angle = val)" @commit="emit('commit')" />
      </PropRow>
    </div>

    <div v-if="effect.type === 'scanlines'" class="space-y-2">
      <PropRow label="Density">
        <PropSlider :model-value="(effect as ScanlinesEffect).density" :min="1" :max="10" :step="1" @update:model-value="(val) => ((effect as ScanlinesEffect).density = val)" @commit="emit('commit')" />
      </PropRow>
      <PropRow label="Opacity">
        <PropSlider :model-value="(effect as ScanlinesEffect).opacity" :min="0" :max="100" :step="1" suffix="%" @update:model-value="(val) => ((effect as ScanlinesEffect).opacity = val)" @commit="emit('commit')" />
      </PropRow>
    </div>

    <div v-if="effect.type === 'outliner'" class="space-y-2">
      <PropRow label="Thickness">
        <PropSlider :model-value="(effect as OutlinerEffect).thickness" :min="1" :max="10" :step="1" suffix="px" @update:model-value="(val) => ((effect as OutlinerEffect).thickness = val)" @commit="emit('commit')" />
      </PropRow>
      <PropRow label="Threshold">
        <PropSlider :model-value="(effect as OutlinerEffect).threshold" :min="0" :max="255" :step="1" @update:model-value="(val) => ((effect as OutlinerEffect).threshold = val)" @commit="emit('commit')" />
      </PropRow>
      <PropRow label="Invert Colors">
        <Checkbox id="invert-outliner" v-model:checked="(effect as OutlinerEffect).invert" @update:checked="() => emit('commit')" />
      </PropRow>
    </div>
  </div>
</template>

<script lang="ts" setup>
import { Checkbox } from '@/components/ui/checkbox'
import { PropRow, PropSlider, PropSelect, PropColor } from '@/components/PropertyPanel'
import type {
  ImageEffect,
  PixelizeEffect,
  RadialPixelEffect,
  CrossCutEffect,
  LiquidEffect,
  OutlinerEffect,
  DotPatternEffect,
  PosterizeEffect,
  TvGlitchEffect,
  HalftoneEffect,
  MirrorEffect,
  VignetteEffect,
  DuotoneEffect,
  RgbShiftEffect,
  MotionBlurEffect,
  ScanlinesEffect,
} from '@/types/imageEffects'

defineProps<{ effect: ImageEffect }>()

const emit = defineEmits<{ commit: [] }>()
</script>
