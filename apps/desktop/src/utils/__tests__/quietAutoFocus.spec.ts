import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { OPENING_FOCUS_ATTRIBUTE, hideOpeningFocusRing } from '../quietAutoFocus'

/** What Reka's focus scope does when a popup opens: announce it, then focus a control */
const openPopup = async (popup: HTMLElement, focus: HTMLElement) => {
  popup.dispatchEvent(new CustomEvent('focusScope.autoFocusOnMount', { bubbles: false, cancelable: true }))
  focus.focus()
  await Promise.resolve()
}

describe('hideOpeningFocusRing', () => {
  let stop: () => void
  let popup: HTMLElement
  let cancel: HTMLButtonElement
  let confirm: HTMLButtonElement
  let field: HTMLInputElement

  beforeEach(() => {
    stop = hideOpeningFocusRing()
    popup = document.createElement('div')
    popup.innerHTML = '<button id="cancel">Cancel</button><button id="confirm">Delete</button><input id="field" />'
    document.body.append(popup)
    cancel = popup.querySelector('#cancel')!
    confirm = popup.querySelector('#confirm')!
    field = popup.querySelector('#field')!
  })

  afterEach(() => {
    stop()
    popup.remove()
  })

  it('marks the button the popup focused on opening', async () => {
    await openPopup(popup, cancel)
    expect(cancel.hasAttribute(OPENING_FOCUS_ATTRIBUTE)).toBe(true)
    expect(document.activeElement).toBe(cancel)
  })

  it('drops the mark when focus moves on, and leaves the next control alone', async () => {
    await openPopup(popup, cancel)
    confirm.focus()
    expect(cancel.hasAttribute(OPENING_FOCUS_ATTRIBUTE)).toBe(false)
    expect(confirm.hasAttribute(OPENING_FOCUS_ATTRIBUTE)).toBe(false)
  })

  it('keeps the ring on a text field', async () => {
    await openPopup(popup, field)
    expect(field.hasAttribute(OPENING_FOCUS_ATTRIBUTE)).toBe(false)
  })

  it('marks nothing once stopped', async () => {
    stop()
    await openPopup(popup, cancel)
    expect(cancel.hasAttribute(OPENING_FOCUS_ATTRIBUTE)).toBe(false)
  })
})
