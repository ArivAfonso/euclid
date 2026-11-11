import { defineComponent, h, type Component, type PropType } from 'vue'
import { Label } from '@/components/ui/label'
import { Switch } from '@/components/ui/switch'
import SliderWithTicks from '@/components/ui/slider/SliderWithTicks.vue'
import { niceTickStep } from '@/utils/sliderTicks'
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { DropdownMenu, DropdownMenuCheckboxItem, DropdownMenuContent, DropdownMenuTrigger } from '@/components/ui/dropdown-menu'
import { ChevronDown } from 'lucide-vue-next'
import { cn } from '@/lib/utils'
import { ICON_GROUP_CLASS, PropSelect, SEGMENTED_CLASS, SEGMENT_CLASS, SMALL_SWITCH_CLASS, iconForLabel, useCompactPanel, useLabelIcons } from '@/components/PropertyPanel'

/**
 * Small building blocks shared by the chart and formula settings, so every
 * editor card has the same fields, switches, sliders and toggles.
 */

/** One label style for every control in the settings: fields, switches and sliders. */
const LABEL_CLASS = 'text-[10px] text-muted-foreground flex items-center gap-1'

/** An optional icon, like the labels in the rest of the right sidebar. */
const iconProp = { type: [Object, Function] as PropType<Component>, default: undefined }

/** A control's label: its icon (when it has one) and its text. */
const labelOf = (text: string, icon?: Component) =>
  h(Label, { class: LABEL_CLASS }, () => [icon ? h(icon, { class: 'h-2.5 w-2.5 shrink-0' }) : null, text])

/**
 * In the compact right sidebar a field is one row (label left, control right)
 * when it has the room, and label-above when it shares the row with others.
 * The switch happens in CSS (a container query on .prop-field).
 */
const compactField = (text: string, control: unknown, icon?: Component) =>
  h('div', { class: 'prop-field' }, [
    h('div', { class: 'prop-field-inner' }, [
      h('span', { class: 'prop-field-label gap-1.5', title: text }, [
        icon ? h(icon, { class: 'h-3 w-3 shrink-0 stroke-[1.5] text-prop-icon' }) : null,
        h('span', { class: 'min-w-0 truncate' }, text),
      ]),
      h('div', { class: 'prop-field-control' }, control as any),
    ]),
  ])

/** A label's icon: the one the field was given, or (in the right sidebar) the one its text calls for */
const iconFor = (label: string, icon: Component | undefined, sidebar: boolean) => icon ?? (sidebar ? iconForLabel(label) : undefined)

export const Field = defineComponent({
  props: { label: { type: String, required: true }, icon: iconProp },
  setup(p, { slots }) {
    const compact = useCompactPanel()
    const icons = useLabelIcons()
    return () => compact ? compactField(p.label, slots.default?.(), iconFor(p.label, p.icon, icons)) : h('div', { class: 'space-y-1' }, [
      labelOf(p.label, p.icon),
      slots.default?.(),
    ])
  },
})

/**
 * A control with only an icon in front of it, for rows whose control says it all.
 * The name is the hover hint (a `title`, which the sidebar draws in its own tooltip).
 */
export const IconRow = defineComponent({
  props: { label: { type: String, required: true }, icon: { type: [Object, Function] as PropType<Component>, required: true } },
  setup(p, { slots }) {
    return () => h('div', { class: 'flex items-center gap-2' }, [
      h('span', { class: 'flex h-6 w-4 shrink-0 items-center justify-center text-prop-icon', title: p.label, 'aria-label': p.label }, h(p.icon, { class: 'h-3 w-3 stroke-[1.5]' })),
      h('div', { class: 'min-w-0 flex-1' }, slots.default?.()),
    ])
  },
})

/**
 * A row of small on / off buttons on one grey track, each drawn as a symbol ("$", "1.2K")
 * or an icon instead of words; the name is the hover hint. Any number can be on at once.
 */
export const FlagToggles = defineComponent({
  props: {
    options: { type: Array as PropType<{ value: string; label: string; text?: string; icon?: Component }[]>, required: true },
    active: { type: Array as PropType<string[]>, required: true },
  },
  emits: ['toggle'],
  setup(p, { emit: e }) {
    return () => h('div', { class: [SEGMENTED_CLASS, 'w-full'], role: 'group' }, p.options.map((opt) => {
      const on = p.active.includes(opt.value)
      return h('button', {
        key: opt.value,
        type: 'button',
        title: opt.label,
        'aria-label': opt.label,
        'aria-pressed': on,
        'data-active': on || undefined,
        class: SEGMENT_CLASS,
        onClick: () => e('toggle', opt.value),
      }, opt.icon ? h(opt.icon) : opt.text)
    }))
  },
})

/**
 * A row of icon buttons (alignment, bold / italic / underline ...). In the
 * right sidebar they share one grey track and the chosen ones are raised
 * pills, like the text panel's style buttons; elsewhere they stay a grid of
 * `columns` separate buttons.
 */
export const IconGroup = defineComponent({
  props: {
    label: { type: String, required: true },
    columns: { type: Number, required: true },
  },
  setup(p, { slots }) {
    const compact = useCompactPanel()
    return () => compact
      ? h('div', { class: [ICON_GROUP_CLASS, 'w-full'], role: 'group', 'aria-label': p.label }, slots.default?.())
      : h('div', {
          class: 'grid w-full gap-1',
          style: { gridTemplateColumns: `repeat(${p.columns}, minmax(0, 1fr))` },
          role: 'group',
          'aria-label': p.label,
        }, slots.default?.())
  },
})

export const SwitchRow = defineComponent({
  props: { label: { type: String, required: true }, modelValue: Boolean, icon: iconProp },
  emits: ['update'],
  setup(p, { emit: e }) {
    const compact = useCompactPanel()
    const icons = useLabelIcons()
    return () => compact
      ? h('div', { class: 'flex min-h-6 items-center justify-between gap-2' }, [
          h('span', { class: 'flex min-w-0 items-center gap-1.5 text-[11px] text-prop-label select-none', title: p.label }, [
            (() => { const icon = iconFor(p.label, p.icon, icons); return icon ? h(icon, { class: 'h-3 w-3 shrink-0 stroke-[1.5] text-prop-icon' }) : null })(),
            h('span', { class: 'truncate' }, p.label),
          ]),
          h(Switch, { class: SMALL_SWITCH_CLASS, checked: p.modelValue, 'aria-label': p.label, 'onUpdate:checked': (v: boolean) => e('update', v) }),
        ])
      : h('div', { class: 'flex items-center justify-between gap-2' }, [
          labelOf(p.label, p.icon),
          h(Switch, { class: SMALL_SWITCH_CLASS, checked: p.modelValue, 'aria-label': p.label, 'onUpdate:checked': (v: boolean) => e('update', v) }),
        ])
  },
})

export const SliderField = defineComponent({
  props: {
    label: { type: String, required: true },
    modelValue: { type: Number, required: true },
    min: { type: Number, default: 0 },
    max: { type: Number, default: 100 },
    step: { type: Number, default: 1 },
    suffix: { type: String, default: '' },
    icon: iconProp,
  },
  emits: ['update'],
  setup(p, { emit: e }) {
    const icons = useLabelIcons()
    return () => h('div', { class: 'space-y-1.5' }, [
      h('div', { class: 'flex items-center justify-between' }, [
        labelOf(p.label, iconFor(p.label, p.icon, icons)),
        // Whole numbers for whole-step sliders (a scaled value like 13.7 shows as 14).
        h('span', { class: 'text-[10px] font-mono text-muted-foreground' }, `${p.step >= 1 ? Math.round(p.modelValue) : Math.round(p.modelValue * 10) / 10}${p.suffix}`),
      ]),
      // Same ruler as the other sliders in the right sidebar.
      h(SliderWithTicks, {
        modelValue: [Math.min(p.max, Math.max(p.min, p.modelValue))],
        min: p.min,
        max: p.max,
        step: p.step,
        tickStep: niceTickStep(p.min, p.max),
        'onUpdate:modelValue': (v?: number[]) => v && e('update', v[0]),
      }),
    ])
  },
})

export const Toggle = defineComponent({
  props: {
    modelValue: { type: String, required: true },
    options: { type: Array as PropType<{ value: string; label: string }[]>, required: true },
  },
  emits: ['update'],
  setup(p, { emit: e, attrs }) {
    const compact = useCompactPanel()
    // A small segmented control in the sidebar
    const segmented = () => h('div', {
      class: [SEGMENTED_CLASS, 'w-full', attrs.class],
      role: 'radiogroup',
    }, p.options.map((opt) => {
      const active = opt.value === p.modelValue
      return h('button', {
        key: opt.value,
        type: 'button',
        role: 'radio',
        'aria-checked': active,
        'data-active': active || undefined,
        class: SEGMENT_CLASS,
        onClick: () => !active && e('update', opt.value),
      }, opt.label)
    }))
    return () => compact ? segmented() : h(ToggleGroup, {
      type: 'single',
      variant: 'outline',
      modelValue: p.modelValue,
      class: ['grid w-full gap-1', attrs.class],
      style: { gridTemplateColumns: `repeat(${p.options.length}, minmax(0, 1fr))` },
      'onUpdate:modelValue': (v: unknown) => v !== undefined && v !== null && v !== '' && e('update', String(v)),
    }, () => p.options.map((opt) => h(ToggleGroupItem, { value: opt.value, class: 'h-7 px-1 text-[11px]' }, () => opt.label)))
  },
})

type Option = { value: string; label: string }

/** The look of every dropdown in the right sidebar. */
const DROPDOWN_CLASS = 'h-7 text-[11px] border border-input hover:bg-accent'

/** One choice from a list, as a dropdown (same props and event as Toggle). */
export const Dropdown = defineComponent({
  props: {
    modelValue: { type: String, required: true },
    options: { type: Array as PropType<Option[]>, required: true },
  },
  emits: ['update'],
  setup(p, { emit: e }) {
    const compact = useCompactPanel()
    return () => compact ? h(PropSelect, {
      class: 'w-full',
      modelValue: p.modelValue,
      options: p.options,
      'onUpdate:modelValue': (v: string | number) => e('update', String(v)),
    }) : h(Select, {
      modelValue: p.modelValue,
      'onUpdate:modelValue': (v: unknown) => v !== undefined && v !== null && v !== '' && e('update', String(v)),
    }, () => [
      h(SelectTrigger, { class: DROPDOWN_CLASS }, () => h(SelectValue)),
      h(SelectContent, null, () => p.options.map((opt) => h(SelectItem, { key: opt.value, value: opt.value, class: 'text-xs py-1' }, () => opt.label))),
    ])
  },
})

/** Any number of on / off options, as a dropdown of checkboxes that stays open while ticking. */
export const MultiDropdown = defineComponent({
  props: {
    modelValue: { type: Array as PropType<string[]>, required: true },
    options: { type: Array as PropType<Option[]>, required: true },
    placeholder: { type: String, default: 'None' },
  },
  emits: ['update'],
  setup(p, { emit: e }) {
    const compact = useCompactPanel()
    const toggle = (value: string, on: boolean) => {
      const next = new Set(p.modelValue)
      if (on) next.add(value)
      else next.delete(value)
      // Keep the options' order.
      e('update', p.options.map((o) => o.value).filter((v) => next.has(v)))
    }
    return () => {
      const label = p.options.filter((o) => p.modelValue.includes(o.value)).map((o) => o.label).join(', ') || p.placeholder
      return h(DropdownMenu, null, () => [
        h(DropdownMenuTrigger, { asChild: true }, () => h('button', {
          type: 'button',
          // Built like SelectTrigger so it matches the single-choice dropdowns.
          class: compact
            ? 'flex h-6 w-full min-w-0 items-center justify-between gap-1 rounded-[5px] border border-transparent bg-prop-box px-2 text-start text-[11px] text-prop-select hover:border-prop-border focus:outline-none data-[state=open]:border-prop-border-strong'
            : cn('flex w-full items-center justify-between rounded-md bg-background px-3 py-2 text-start ring-offset-background focus:outline-none', DROPDOWN_CLASS),
        }, [
          h('span', { class: 'truncate' }, label),
          h(ChevronDown, { class: compact ? 'h-3 w-3 shrink-0 text-prop-icon' : 'h-4 w-4 shrink-0 opacity-50' }),
        ])),
        h(DropdownMenuContent, { align: 'start', class: 'min-w-[var(--reka-dropdown-menu-trigger-width)]' }, () => p.options.map((opt) => h(DropdownMenuCheckboxItem, {
          key: opt.value,
          modelValue: p.modelValue.includes(opt.value),
          class: 'text-xs py-1 text-prop-select',
          'onUpdate:modelValue': (v: boolean | 'indeterminate') => toggle(opt.value, v === true),
          onSelect: (ev: Event) => ev.preventDefault(),
        }, () => opt.label))),
      ])
    }
  },
})
