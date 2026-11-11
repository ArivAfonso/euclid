/**
 * Shared looks for the property sidebar (a Figma UI3-style inspector), for
 * controls that cannot use the Prop* components directly (popover / dropdown
 * triggers and the like). Colors come from the --prop-* tokens in
 * tailwindcss.scss.
 *
 * The vocabulary: inputs are filled grey boxes, dropdowns and buttons are
 * outlined, toggles in a group sit on a grey track and the chosen one is a
 * raised white pill. Focus and open dropdowns get a darker neutral hairline
 * (never a blue border); the accent (blue) is kept for slider fills, switches
 * and the soft background of a toggle whose settings popover is open.
 */

/** Thin-stroked 16px icons, like Figma's. */
const ICON_SVG = '[&_svg]:h-4 [&_svg]:w-4 [&_svg]:shrink-0 [&_svg]:stroke-[1.5]'

/** Focus ring shared by every control. */
const FOCUS = 'focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-inset focus-visible:ring-prop-border-strong'

/**
 * A borderless 24px icon button. `data-active` marks a toggle that is on;
 * an open popover / menu shows in red, so an open settings button stands out.
 */
export const ICON_BUTTON_CLASS = [
  'inline-flex h-6 min-w-6 shrink-0 items-center justify-center gap-1 rounded-[5px] px-1 text-[11px] text-prop-icon transition-colors',
  'hover:bg-prop-hover hover:text-prop-value',
  FOCUS,
  'disabled:pointer-events-none disabled:opacity-35',
  'data-[active]:bg-prop-active data-[active]:text-prop-value',
  'data-[state=open]:bg-red-500/15 data-[state=open]:text-red-500',
  ICON_SVG,
].join(' ')

/**
 * A row of icon buttons on one grey track (Figma's align / flip groups). The
 * buttons share the width; a `data-active` one is a raised pill, so the group
 * also works as a segmented toggle.
 */
export const ICON_GROUP_CLASS = [
  'flex h-6 min-w-0 flex-1 items-center rounded-[5px] bg-prop-box',
  '[&>*]:h-6 [&>*]:min-w-0 [&>*]:flex-1 [&>*]:rounded-[5px]',
  // `button` in these selectors outranks the icon button's own hover / active looks
  '[&>button:hover]:bg-prop-box-hover',
  '[&>button[data-active]]:bg-prop-segment [&>button[data-active]]:text-prop-value [&>button[data-active]]:shadow-[inset_0_0_0_1px_hsl(var(--prop-border))]',
  '[&>button[data-state=open]]:bg-red-500/15 [&>button[data-state=open]]:text-red-500',
].join(' ')

/**
 * An outlined button with a label (Figma's "Edit image"): put the icon first,
 * then the text in a span. `data-active` marks it as switched on.
 */
export const TEXT_BUTTON_CLASS = [
  'inline-flex h-6 min-w-0 items-center justify-center gap-1.5 rounded-[5px] border border-prop-border bg-transparent px-2 text-[11px] text-prop-value transition-colors',
  'hover:bg-prop-hover',
  'focus-visible:outline-none focus-visible:border-prop-border-strong',
  'disabled:pointer-events-none disabled:opacity-40',
  'data-[state=open]:border-prop-border-strong',
  'data-[active]:border-prop-border-strong data-[active]:bg-prop-active',
  '[&>span]:truncate [&_svg]:h-3.5 [&_svg]:w-3.5 [&_svg]:shrink-0 [&_svg]:stroke-[1.5] [&_svg]:text-prop-icon',
].join(' ')

/**
 * A solid red call-to-action (Export, Upload, Add to page). The same red as
 * the little dot on modal headings. Add it to the shared <Button> through its
 * `class` (tailwind-merge lets it replace the variant's own fill and text).
 */
export const RED_FILL_CLASS = 'border-transparent bg-red-600 text-white hover:bg-red-700 hover:text-white data-[state=open]:bg-red-700'

/** The same red button for a native <button> (a 24px one, like TEXT_BUTTON_CLASS): put the icon first, then the text in a span. */
export const RED_BUTTON_CLASS = [
  'inline-flex h-6 min-w-0 items-center justify-center gap-1.5 rounded-[5px] border px-2 text-[11px] font-medium transition-colors',
  RED_FILL_CLASS,
  'focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-inset focus-visible:ring-white/70',
  'disabled:pointer-events-none disabled:opacity-40',
  '[&>span]:truncate [&_svg]:h-3.5 [&_svg]:w-3.5 [&_svg]:shrink-0 [&_svg]:stroke-[1.5] [&_svg]:text-white',
].join(' ')

/** Trigger of a shared dropdown component (font picker ...): an outlined dropdown, chevron at the end. */
export const FIELD_TRIGGER_CLASS = [
  'h-6 w-full min-w-0 justify-between gap-1.5 rounded-[5px] border border-transparent bg-prop-box px-2 text-[11px] font-normal text-prop-select shadow-none',
  'hover:border-prop-border hover:bg-prop-box dark:bg-prop-box dark:hover:bg-prop-box',
  'focus-visible:ring-0 focus-visible:border-prop-border-strong data-[state=open]:border-prop-border-strong',
  '[&_svg]:ml-0 [&_svg]:h-3 [&_svg]:w-3 [&_svg]:text-prop-icon [&_svg]:opacity-100',
].join(' ')

/** A plain text field in a row (QR / barcode content ...): a filled box. */
export const TEXT_INPUT_CLASS = [
  'h-6 w-full min-w-0 rounded-[5px] border border-transparent bg-prop-box px-2 text-[11px] text-prop-value outline-none transition-colors',
  'placeholder:text-prop-dim hover:border-prop-border focus:border-prop-border-strong focus:bg-transparent',
].join(' ')

/** A segmented control: a grey track, and its segments (`data-active` on the chosen one, a raised pill). */
export const SEGMENTED_CLASS = 'flex h-6 min-w-0 items-center rounded-[5px] bg-prop-box'
export const SEGMENT_CLASS = [
  'flex h-full min-w-0 flex-1 items-center justify-center truncate rounded-[5px] px-1.5 text-[11px] text-prop-label transition-colors hover:text-prop-value',
  FOCUS,
  'data-[active]:bg-prop-segment data-[active]:text-prop-value data-[active]:shadow-[inset_0_0_0_1px_hsl(var(--prop-border))]',
  ICON_SVG,
].join(' ')

/** Shrinks the shared Switch to row size (its thumb is the inner span), in the accent when on. */
export const SMALL_SWITCH_CLASS = 'h-4 w-7 data-[state=checked]:bg-prop-accent [&>span]:h-3 [&>span]:w-3 [&>span[data-state=checked]]:translate-x-3'

/** One block of rows in a settings popover; blocks are separated by hairlines. */
export const POPOVER_SECTION_CLASS = 'space-y-2 px-4 py-3'

// ─── The left sidebar's panels: things to add, rather than properties ───

/** A 40px bar across the top of a panel (search, tabs, a title and its actions), with a hairline below. */
export const PANEL_BAR_CLASS = 'flex h-10 shrink-0 items-center gap-1 border-b border-prop-divider px-4'

/**
 * A text tab in a panel's bar (Figma's "File | Assets"): `data-active` puts
 * the chosen one on a grey pill.
 */
export const TAB_CLASS = [
  'inline-flex h-6 shrink-0 items-center rounded-[5px] px-2 text-[11px] font-medium text-prop-label transition-colors',
  'hover:text-prop-value',
  FOCUS,
  'data-[active]:bg-prop-active data-[active]:text-prop-value',
].join(' ')

/**
 * A tile in a grid of things to add: an icon (or a small preview) over a
 * short label, on a grey box. `data-active` marks the chosen one (the brush
 * that is drawing ...) with a darker neutral hairline, never a blue one.
 * Size lucide icons through the tile; previews keep their own size.
 */
export const TILE_CLASS = [
  'flex min-w-0 flex-col items-center justify-center gap-1 rounded-[5px] bg-prop-box px-1 text-[11px] text-prop-label transition-colors',
  'hover:bg-prop-box-hover hover:text-prop-value',
  FOCUS,
  'data-[active]:bg-prop-active data-[active]:text-prop-value data-[active]:shadow-[inset_0_0_0_1px_hsl(var(--prop-border-strong))]',
  '[&_.lucide]:h-4 [&_.lucide]:w-4 [&_.lucide]:shrink-0 [&_.lucide]:stroke-[1.5] [&_.lucide]:text-prop-icon',
  '[&>span]:w-full [&>span]:truncate [&>span]:text-center',
].join(' ')

/**
 * A borderless icon cell in a dense grid (shapes, lines, icons): only a
 * hover tint, like Figma's asset grids.
 */
export const ICON_CELL_CLASS = [
  'flex aspect-square min-w-0 items-center justify-center rounded-[5px] text-prop-icon transition-colors',
  'hover:bg-prop-hover hover:text-prop-value',
  FOCUS,
].join(' ')

/**
 * A preview image to click (templates, pages, uploads, photos): a grey box
 * that gets a neutral hairline on hover. `data-active` (the current page ...)
 * is a 2px ring in the value color: dark on light, light on dark.
 */
export const THUMB_CLASS = [
  'relative block min-w-0 overflow-hidden rounded-[5px] bg-prop-box transition-shadow',
  'hover:shadow-[0_0_0_1px_hsl(var(--prop-border-strong))]',
  'focus-visible:outline-none focus-visible:shadow-[0_0_0_1px_hsl(var(--prop-border-strong))]',
  'data-[active]:shadow-[0_0_0_2px_hsl(var(--prop-value))]',
].join(' ')

/** A full-width row in a list (quick-start tables ...): icon, label, a dim detail at the end. */
export const LIST_ROW_CLASS = [
  'flex h-7 w-full min-w-0 items-center gap-2 rounded-[5px] px-2 text-left text-[11px] text-prop-value transition-colors',
  'hover:bg-prop-hover',
  FOCUS,
  ICON_SVG,
  '[&_svg]:text-prop-icon',
].join(' ')

/** A keyboard key in a hint ("Ctrl+M") */
export const KBD_CLASS = 'shrink-0 rounded-[3px] bg-prop-box px-1 font-mono text-[10px] leading-4 text-prop-value'

/** Quiet helper text under a block of controls */
export const HINT_CLASS = 'text-[11px] leading-4 text-prop-label select-none'
