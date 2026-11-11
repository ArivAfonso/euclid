/**
 * Formatting commands reachable from keyboard shortcuts while a text box is
 * being edited. The editor UI registers what each command does (it needs
 * font loading and history), so the text box only has to map keys to names.
 */

export type TextCommand =
  | 'bold' | 'italic' | 'underline' | 'strikethrough'
  | 'superscript' | 'subscript' | 'clearFormatting'
  | 'link' | 'bulletList' | 'numberList'
  | 'alignLeft' | 'alignCenter' | 'alignRight' | 'alignJustify'

type CommandRunner = (command: TextCommand, textbox: unknown) => boolean

let runner: CommandRunner | null = null

export const setTextCommandRunner = (next: CommandRunner | null) => {
  runner = next
}

export const runTextCommand = (command: TextCommand, textbox: unknown): boolean => runner?.(command, textbox) ?? false

/** Ctrl/⌘ shortcuts, as in Google Docs and Word */
export function shortcutCommand(e: KeyboardEvent): TextCommand | null {
  if (e.altKey) return null
  if (e.shiftKey) {
    switch (e.code) {
      case 'KeyX': return 'strikethrough'
      case 'Digit7': return 'numberList'
      case 'Digit8': return 'bulletList'
      case 'KeyL': return 'alignLeft'
      case 'KeyE': return 'alignCenter'
      case 'KeyR': return 'alignRight'
      case 'KeyJ': return 'alignJustify'
      default: return null
    }
  }
  switch (e.code) {
    case 'KeyB': return 'bold'
    case 'KeyI': return 'italic'
    case 'KeyU': return 'underline'
    case 'KeyK': return 'link'
    case 'Period': return 'superscript'
    case 'Comma': return 'subscript'
    case 'Backslash': return 'clearFormatting'
    default: return null
  }
}
