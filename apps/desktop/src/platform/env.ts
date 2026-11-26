/**
 * Whether the renderer runs in the Tauri desktop app or a browser (the
 * `src/platform/` abstraction from docs/TAURI_MIGRATION_PLAN.md, decision 2).
 *
 * Tauri v2 sets `window.isTauri` before any page script runs; this is the same
 * flag `isTauri()` from `@tauri-apps/api/core` reads. It is read directly so
 * this module has no import cost and works in the web build.
 */
const w = typeof window !== 'undefined' ? (window as any) : undefined

export const isTauri: boolean = !!w?.isTauri

/** The desktop app (there is one desktop shell: Tauri) */
export const isDesktop: boolean = isTauri

/** Running on Windows. WebView2, like every browser there, says so in its user agent. */
export const isWindows: boolean = typeof navigator !== 'undefined' && /\bWindows\b/.test(navigator.userAgent)

/** Running on macOS. WKWebView, like Safari, reports "Macintosh" in its user agent. */
export const isMac: boolean = typeof navigator !== 'undefined' && /\bMacintosh\b/.test(navigator.userAgent)

/**
 * The macOS desktop app, which keeps the native window frame: the traffic
 * lights sit over the left end of the app's titlebar (`titleBarStyle: Overlay`
 * in src-tauri/tauri.macos.conf.json), so the titlebar leaves room for them and
 * draws no window buttons of its own. Windows and Linux are frameless.
 */
export const hasNativeWindowControls: boolean = isTauri && isMac
