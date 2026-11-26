/**
 * Opens links outside the app (`openExternal` in
 * docs/TAURI_MIGRATION_PLAN.md).
 *
 * The Tauri webview drops `window.open` calls, so links go to the system
 * through tauri-plugin-opener, whose capability scope (`opener:allow-default-urls`)
 * also limits them to these schemes. In the web build it's `window.open`, a
 * new tab.
 */
import { openUrl } from '@tauri-apps/plugin-opener'
import { isTauri } from './env'

/** Web pages, email and phone links. Anything else is ignored. */
const EXTERNAL_URL = /^(https?:\/\/|mailto:|tel:)/i

export function isExternalUrl(url: string): boolean {
  return EXTERNAL_URL.test(url)
}

/** Opens `url` in the default browser, mail app or phone app. */
export async function openExternal(url: string): Promise<void> {
  if (!isExternalUrl(url)) return
  if (isTauri) return openUrl(url)
  window.open(url, '_blank', 'noopener,noreferrer')
}
