import { inject, provide, type InjectionKey } from 'vue'

/**
 * Property-panel building blocks styled after Figma's UI3 inspector: flat
 * sections with labels above filled fields, Fill / Stroke / Effects lists
 * whose entries are added with + and edited in floating settings popovers,
 * and scrubbable number fields.
 */
export { default as PanelSection } from './PanelSection.vue'
export { default as PropRow } from './PropRow.vue'
export { default as PropField } from './PropField.vue'
export { default as PropNumber } from './PropNumber.vue'
export { default as PropSlider } from './PropSlider.vue'
export { default as PropColor } from './PropColor.vue'
export { default as PropSelect } from './PropSelect.vue'
export { default as PropIconButton } from './PropIconButton.vue'
export { default as PropPopover } from './PropPopover.vue'
export { default as PropLayerRow } from './PropLayerRow.vue'
export { default as PropSearch } from './PropSearch.vue'
export type { PropOption } from './PropSelect.vue'
export { providePropInline, usePropInline, provideSliderHeader, useSliderHeader } from './context'
export type { SliderHeader } from './context'
export { provideLabelIcons, useLabelIcons, iconForLabel } from './labelIcons'
export {
  AngleIcon, StrokeWeightIcon, LetterSpacingIcon, LineHeightIcon, OpacityIcon, BlurIcon,
  JoinMiterIcon, JoinRoundIcon, JoinBevelIcon, CapButtIcon, CapSquareIcon, CapRoundIcon,
  CornerRadiusIcon, IndependentCornersIcon, DropShadowIcon, SolidFillIcon, GradientFillIcon,
} from './icons'
export {
  ICON_BUTTON_CLASS, ICON_GROUP_CLASS, TEXT_BUTTON_CLASS, RED_BUTTON_CLASS, RED_FILL_CLASS, FIELD_TRIGGER_CLASS, TEXT_INPUT_CLASS, SMALL_SWITCH_CLASS,
  SEGMENTED_CLASS, SEGMENT_CLASS, POPOVER_SECTION_CLASS,
  PANEL_BAR_CLASS, TAB_CLASS, TILE_CLASS, ICON_CELL_CLASS, THUMB_CLASS, LIST_ROW_CLASS, KBD_CLASS, HINT_CLASS,
} from './styles'

/**
 * Provided by the right sidebar so shared editors (chart / formula settings,
 * also used in their own dialogs) switch to the compact layout inside it.
 */
export const COMPACT_PANEL_KEY: InjectionKey<boolean> = Symbol('compact-property-panel')

export const provideCompactPanel = () => provide(COMPACT_PANEL_KEY, true)
export const useCompactPanel = () => inject(COMPACT_PANEL_KEY, false)

/** One tooltip for both sidebars, for the `title` hints of their controls (see useSidebarTooltip) */
export { default as SidebarTooltip } from './SidebarTooltip.vue'
export { useSidebarTooltip } from './useSidebarTooltip'
export type { SidebarTip } from './useSidebarTooltip'

/** One custom icon per image effect, by its type (see effectIcons) */
export { IMAGE_EFFECT_ICONS } from './effectIcons'
