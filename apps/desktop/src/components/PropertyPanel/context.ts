import { computed, inject, provide, ref, type ComputedRef, type InjectionKey, type Ref } from 'vue'

/**
 * Settings popovers lay their rows out label-left (Figma's "Stroke settings",
 * "Type details" ...), while the sidebar puts labels above the fields.
 */
const PROP_INLINE_KEY: InjectionKey<boolean> = Symbol('prop-inline-rows')

/** `false` puts the labels back above the fields, for a popover of sidebar-style sliders (image adjustments) */
export const providePropInline = (inline = true) => provide(PROP_INLINE_KEY, inline)
export const usePropInline = () => inject(PROP_INLINE_KEY, false)

/**
 * A slider reads out its value on its row's label line, right-aligned (the
 * way the sidebar's sliders always did): the row or field above it provides
 * this, the slider fills in `text`. `visible` is false when the row has no
 * label line to put it on, and the slider then keeps its own number box.
 */
export interface SliderHeader {
  text: Ref<string>
  /** How many sliders sit on the row: the value is only read out for one */
  count: Ref<number>
  visible: ComputedRef<boolean>
}

const SLIDER_HEADER_KEY: InjectionKey<SliderHeader> = Symbol('prop-slider-header')

export const provideSliderHeader = (visible: () => boolean): SliderHeader => {
  const header: SliderHeader = { text: ref(''), count: ref(0), visible: computed(visible) }
  provide(SLIDER_HEADER_KEY, header)
  return header
}
export const useSliderHeader = () => inject(SLIDER_HEADER_KEY, null)
