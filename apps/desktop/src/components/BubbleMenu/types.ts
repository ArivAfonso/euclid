import type { Component } from 'vue'

export interface BubbleMenuEntry {
  label: string
  icon?: Component
  checked?: boolean
  disabled?: boolean
  onSelect: () => void
}

export type BubbleItem =
  /** An icon button, with `text` beside the icon for an element's main action */
  | {
      kind: 'button'
      label: string
      icon: Component
      text?: string
      active?: boolean
      disabled?: boolean
      danger?: boolean
      onClick: () => void
    }
  /** A color swatch opening a picker; `onInput` fires continuously while dragging */
  | { kind: 'color'; label: string; icon: Component; value: string; onInput: (color: string) => void }
  /** A dropdown of entries ('separator' draws a divider) */
  | { kind: 'menu'; label: string; icon: Component; entries: Array<BubbleMenuEntry | 'separator'> }
  | { kind: 'separator' }
