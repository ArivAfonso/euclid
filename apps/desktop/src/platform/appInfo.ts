/**
 * Version details for Help → About and System Info.
 */
import { invoke } from '@tauri-apps/api/core'
import { isTauri } from './env'

export interface AppInfo {
  /** "Tauri" or "Web Browser" */
  shell: string
  /** Euclid's own version, when the shell knows it */
  appVersion?: string
  /** Label and version pairs, e.g. `['WebView2', '131.0.2903.70']` */
  versions: [string, string][]
}

interface TauriAppInfo {
  version: string
  tauriVersion: string
  webviewVersion: string | null
  os: string
  arch: string
}

/** The engine that renders the app in Tauri, by OS */
const WEBVIEW_NAMES: Record<string, string> = { windows: 'WebView2', macos: 'WebKit', linux: 'WebKitGTK' }

export async function getAppInfo(): Promise<AppInfo> {
  if (isTauri) {
    const info = await invoke<TauriAppInfo>('app_info')
    return {
      shell: 'Tauri',
      appVersion: info.version,
      versions: [
        ['Tauri', info.tauriVersion],
        [WEBVIEW_NAMES[info.os] ?? 'Webview', info.webviewVersion ?? 'Unknown'],
        ['OS', `${info.os} (${info.arch})`],
      ],
    }
  }

  return { shell: 'Web Browser', versions: [] }
}
