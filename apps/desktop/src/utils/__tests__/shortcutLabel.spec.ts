import { describe, expect, it } from 'vitest'
import { shortcutLabel } from '../shortcutLabel'

describe('shortcutLabel', () => {
  it('leaves shortcuts alone off the Mac', () => {
    expect(shortcutLabel('Ctrl+X', false)).toBe('Ctrl+X')
    expect(shortcutLabel('Ctrl + Shift + G', false)).toBe('Ctrl + Shift + G')
  })

  it('writes Ctrl as Command on a Mac', () => {
    expect(shortcutLabel('Ctrl+X', true)).toBe('⌘X')
    expect(shortcutLabel('Ctrl + D', true)).toBe('⌘D')
    expect(shortcutLabel('Ctrl+,', true)).toBe('⌘,')
  })

  it('orders modifiers the way Apple does', () => {
    expect(shortcutLabel('Ctrl+Shift+G', true)).toBe('⇧⌘G')
    expect(shortcutLabel('Ctrl+Alt+I', true)).toBe('⌥⌘I')
    expect(shortcutLabel('Shift + F5', true)).toBe('⇧F5')
  })

  it('keeps plain keys as written', () => {
    expect(shortcutLabel('Delete', true)).toBe('Delete')
    expect(shortcutLabel('Enter', true)).toBe('Enter')
    expect(shortcutLabel('F5', true)).toBe('F5')
  })

  it('keeps a plus key and anything it does not understand', () => {
    expect(shortcutLabel('Ctrl++', true)).toBe('⌘+')
    expect(shortcutLabel('Ctrl+Click', true)).toBe('⌘Click')
    expect(shortcutLabel('Tab+Enter', true)).toBe('Tab+Enter')
  })
})
