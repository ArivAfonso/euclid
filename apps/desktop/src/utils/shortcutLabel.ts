import { isMac } from '@/platform/env'

// Apple's order for modifiers in a shortcut: Control, Option, Shift, Command
const MAC_MODIFIERS: [name: RegExp, glyph: string][] = [
  [/^(ctrl|control|cmd|command|meta)$/i, '⌘'],
  [/^(alt|option)$/i, '⌥'],
  [/^shift$/i, '⇧'],
]
const MAC_ORDER = ['⌥', '⇧', '⌘']

/**
 * A shortcut as the platform writes it. The app's shortcuts are Ctrl on Windows
 * and Linux and Command on a Mac, so "Ctrl+Shift+G" reads "⇧⌘G" there. Keys that
 * are not modifier combos ("Delete", "Enter", "Shift + F5" apart from its Shift)
 * stay as they are.
 */
export function shortcutLabel(text: string, mac: boolean = isMac): string {
  if (!mac) return text
  // "Ctrl++" is Ctrl and the plus key
  const plusKey = text.trim().endsWith('+')
  const modifiers = plusKey ? text.trim().slice(0, -1).replace(/\s*\+\s*$/, '') : text
  const parts = modifiers.split('+').map((part) => part.trim())
  if (!plusKey && parts.length < 2) return text
  if (!parts[0]) return text

  const key = plusKey ? '+' : (parts.pop() as string)
  const glyphs: string[] = []
  for (const part of parts) {
    const found = MAC_MODIFIERS.find(([name]) => name.test(part))
    if (!found) return text
    glyphs.push(found[1])
  }
  glyphs.sort((a, b) => MAC_ORDER.indexOf(a) - MAC_ORDER.indexOf(b))
  return [...new Set(glyphs)].join('') + (key.length === 1 ? key.toUpperCase() : key)
}
