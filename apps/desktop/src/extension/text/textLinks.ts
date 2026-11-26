/** Hyperlink helpers shared by the editor UI and the canvas */
import { openExternal } from '@/platform/external'

const ALLOWED_PROTOCOLS = ['http:', 'https:', 'mailto:', 'tel:']

/**
 * Turns what someone typed into a link target: adds https:// to bare domains
 * and mailto: to bare email addresses. Returns null for anything that isn't
 * a web, email or phone link (javascript:, file:, …).
 */
export function normalizeLinkUrl(input: string): string | null {
  const value = input.trim()
  if (!value) return null
  if (/^[^\s@/]+@[^\s@/]+\.[^\s@/]+$/.test(value)) return `mailto:${value}`
  const withProtocol = /^[a-z][a-z0-9+.-]*:/i.test(value) ? value : `https://${value}`
  try {
    const url = new URL(withProtocol)
    if (!ALLOWED_PROTOCOLS.includes(url.protocol)) return null
    if ((url.protocol === 'http:' || url.protocol === 'https:') && !url.hostname.includes('.') && url.hostname !== 'localhost') return null
    return url.href
  } catch {
    return null
  }
}

/** Short form for tooltips and chips: no protocol, no trailing slash */
export const displayLinkUrl = (url: string) => url.replace(/^(https?:\/\/|mailto:|tel:)/, '').replace(/\/$/, '')

/**
 * Opens a link outside the editor: a new tab in a browser, the system browser
 * or mail app in the desktop app. Never by changing the page's location, which
 * would navigate the editor itself away.
 */
export function openLink(url: string) {
  const safe = normalizeLinkUrl(url)
  if (safe) openExternal(safe)
}
