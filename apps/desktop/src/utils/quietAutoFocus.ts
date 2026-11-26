/**
 * A popup (dialog, sheet, popover ...) moves focus to its first control as it
 * opens. The webview can count that as keyboard focus, so the control (Cancel,
 * in a confirm dialog) shows its focus ring before any key was pressed.
 *
 * The control focused on opening is marked, and the stylesheet hides its ring
 * (tailwindcss.scss). It stays focused, so Enter and Space still work. The
 * mark goes when focus leaves, and anything focused after (Tab ...) has its
 * ring as usual.
 *
 * Reka UI's focus scope announces the opening with this event, just before it
 * moves focus; it's listened for in the capture phase because it doesn't bubble.
 */
const AUTOFOCUS_ON_MOUNT = 'focusScope.autoFocusOnMount'

export const OPENING_FOCUS_ATTRIBUTE = 'data-opening-focus'

// Controls that show a ring. Text fields keep theirs: it shows where typing goes.
const BUTTON_LIKE = 'button, [role="button"], [role="tab"], a[href]'

export const hideOpeningFocusRing = () => {
  const onOpening = (event: Event) => {
    const popup = event.target as HTMLElement | null
    // Focus moves right after this listener returns; a microtask runs once it has
    queueMicrotask(() => {
      const focused = document.activeElement
      if (!(focused instanceof HTMLElement) || focused === popup || !popup?.contains(focused)) return
      if (!focused.matches(BUTTON_LIKE)) return
      focused.setAttribute(OPENING_FOCUS_ATTRIBUTE, '')
      focused.addEventListener('blur', () => focused.removeAttribute(OPENING_FOCUS_ATTRIBUTE), { once: true })
    })
  }
  document.addEventListener(AUTOFOCUS_ON_MOUNT, onOpening, true)
  return () => document.removeEventListener(AUTOFOCUS_ON_MOUNT, onOpening, true)
}
