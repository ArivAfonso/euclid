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

export const Field = defineComponent({
  props: { label: { type: String, required: true }, icon: iconProp },
  setup(p, { slots }) {
    return () => h('div', { class: 'space-y-1' }, [
      labelOf(p.label, p.icon),
      slots.default?.(),
    ])
  },
})

export const SwitchRow = defineComponent({
  props: { label: { type: String, required: true }, modelValue: Boolean, icon: iconProp },
  emits: ['update'],
  setup(p, { emit: e }) {
    return () => h('div', { class: 'flex items-center justify-between gap-2' }, [
      labelOf(p.label, p.icon),
      h(Switch, { checked: p.modelValue, 'onUpdate:checked': (v: boolean) => e('update', v) }),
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
    return () => h('div', { class: 'space-y-1.5' }, [
      h('div', { class: 'flex items-center justify-between' }, [
        labelOf(p.label, p.icon),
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
    return () => h(ToggleGroup, {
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
    return () => h(Select, {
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
          class: cn('flex w-full items-center justify-between rounded-md bg-background px-3 py-2 text-start ring-offset-background focus:outline-none', DROPDOWN_CLASS),
        }, [
          h('span', { class: 'truncate' }, label),
          h(ChevronDown, { class: 'h-4 w-4 shrink-0 opacity-50' }),
        ])),
        h(DropdownMenuContent, { align: 'start', class: 'min-w-[var(--reka-dropdown-menu-trigger-width)]' }, () => p.options.map((opt) => h(DropdownMenuCheckboxItem, {
          key: opt.value,
          modelValue: p.modelValue.includes(opt.value),
          class: 'text-xs py-1',
          'onUpdate:modelValue': (v: boolean | 'indeterminate') => toggle(opt.value, v === true),
          onSelect: (ev: Event) => ev.preventDefault(),
        }, () => opt.label))),
      ])
    }
  },
})
