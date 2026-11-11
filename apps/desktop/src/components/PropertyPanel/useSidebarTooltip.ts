import { onBeforeUnmount, onMounted, ref } from 'vue'

/**
 * One tooltip for both sidebars, drawn in the same glass look as the other
 * tooltips in the app. The sidebars' hints are `title` attributes, which the
 * browser draws in its own style. While the pointer is on such a control, its
 * hint moves to a stash attribute and is shown here instead; it goes back to
 * `title` when the pointer leaves. No template needs to change.
 *
 * Controls count as a sidebar when they sit inside a `data-tip-scope` element:
 * the sidebars themselves, and their settings popovers (drawn outside them).
 * Mount it once (the editor does): every instance listens to the whole document.
 */

const SHOW_DELAY = 400
const STASH = 'data-tip-title'
const SCOPE = '[data-tip-scope]'

/**
 * Viewport position: just below the control, and lined up with the control's
 * edge on the window's outer side, so the tip runs toward the canvas: its
 * right edge in the right sidebar, its left edge in the left one.
 */
export type SidebarTip = { text: string; top: number } & ({ right: number } | { left: number })

export const useSidebarTooltip = () => {
  const tip = ref<SidebarTip | null>(null)
  let current: HTMLElement | null = null
  let timer: ReturnType<typeof setTimeout> | undefined

  /** Hide the tooltip now; the control keeps its hint taken over until the pointer leaves */
  const hide = () => {
    clearTimeout(timer)
    tip.value = null
  }

  /** Hide, and give the control its `title` back */
  const release = () => {
    hide()
    if (current) {
      const hint = current.getAttribute(STASH)
      if (hint !== null) {
        current.setAttribute('title', hint)
        current.removeAttribute(STASH)
      }
    }
    current = null
  }

  const onPointerOver = (event: PointerEvent) => {
    const hit = (event.target as Element | null)?.closest?.(`[title], [${STASH}]`) as HTMLElement | null | undefined
    const control = hit?.closest(SCOPE) ? hit : null
    if (control === current) return
    release()
    if (!control) return

    const text = control.getAttribute('title') || control.getAttribute(STASH)
    if (!text) return
    // Take the hint over from the browser, which would draw its own tooltip
    control.setAttribute(STASH, text)
    control.removeAttribute('title')
    current = control
    timer = setTimeout(() => {
      const rect = control.getBoundingClientRect()
      const top = rect.bottom + 6
      tip.value = rect.left < window.innerWidth / 2
        ? { text, top, left: rect.left }
        : { text, top, right: window.innerWidth - rect.right }
    }, SHOW_DELAY)
  }

  // Capture phase: the listeners see every pointer event, including those inside portaled popovers
  onMounted(() => {
    document.addEventListener('pointerover', onPointerOver, true)
    document.addEventListener('pointerdown', hide, true)
    document.addEventListener('scroll', release, true)
    document.documentElement.addEventListener('mouseleave', release)
  })

  onBeforeUnmount(() => {
    document.removeEventListener('pointerover', onPointerOver, true)
    document.removeEventListener('pointerdown', hide, true)
    document.removeEventListener('scroll', release, true)
    document.documentElement.removeEventListener('mouseleave', release)
    release()
  })

  return { tip }
}
