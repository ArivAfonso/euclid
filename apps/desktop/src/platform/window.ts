/**
 * Window controls for the desktop app (`desktop.window` in
 * docs/TAURI_MIGRATION_PLAN.md). Every call is a no-op in the web build.
 */
import { invoke } from '@tauri-apps/api/core'
import { listen } from '@tauri-apps/api/event'
import { getCurrentWindow } from '@tauri-apps/api/window'
import { isTauri } from './env'

/** Runs before the window closes, typically to save the open project. Returning `false` keeps it open. */
export type CloseHandler = () => unknown

let closeHandler: CloseHandler | undefined
let listeningForClose = false

/** Whether to go ahead with the close. A handler that breaks must not make the window impossible to close. */
async function runCloseHandler(): Promise<boolean> {
  try {
    return (await closeHandler?.()) !== false
  } catch (err) {
    console.error('Save before close failed:', err)
    return true
  }
}

/**
 * The app asks before closing (OS close button, Alt+F4, or `requestClose`):
 * run the close handler, then tell it to go ahead or to stay open. Registered
 * once; the window closes anyway after a few seconds if it never hears back,
 * so it's told right away that the handler is running (see lib.rs).
 */
function listenForClose() {
  if (listeningForClose) return
  listeningForClose = true
  if (!isTauri) return
  listen('prepare-close', async () => {
    await invoke('close_saving')
    await invoke((await runCloseHandler()) ? 'confirm_close' : 'keep_open')
  })
}

export const desktopWindow = {
  minimize(): Promise<void> {
    if (isTauri) return getCurrentWindow().minimize()
    return Promise.resolve()
  },

  toggleMaximize(): Promise<void> {
    if (isTauri) return getCurrentWindow().toggleMaximize()
    return Promise.resolve()
  },

  /**
   * Closes the window the way the OS close button does: the close handler
   * runs first (see `onCloseRequested`).
   */
  async requestClose(): Promise<void> {
    if (isTauri) return getCurrentWindow().close()
  },

  /**
   * Sets the function that runs before the window closes, for every kind of
   * close: the titlebar, the OS close button and Alt+F4. There is one handler;
   * a later call replaces it. If it returns `false`, the window stays open.
   * Returns a function that removes it.
   */
  onCloseRequested(handler: CloseHandler): () => void {
    closeHandler = handler
    listenForClose()
    return () => {
      if (closeHandler === handler) closeHandler = undefined
    }
  },

  async toggleFullscreen(): Promise<void> {
    if (!isTauri) return
    const win = getCurrentWindow()
    await win.setFullscreen(!(await win.isFullscreen()))
  },

  /**
   * Opens devtools. Only works in debug builds, and can't close them: WebView2
   * has no API for that.
   */
  openDevtools(): Promise<void> {
    if (isTauri) return invoke('open_devtools')
    return Promise.resolve()
  },

  /**
   * Shows and focuses the window. It starts hidden so it never flashes an
   * unpainted frame.
   */
  async show(): Promise<void> {
    if (!isTauri) return
    const win = getCurrentWindow()
    await win.show()
    await win.setFocus()
  },

  /**
   * Calls `callback` with the current maximized state, then again whenever it
   * changes. Returns a function that stops listening.
   */
  onMaximizedChange(callback: (maximized: boolean) => void): () => void {
    return watchOnResize((win) => win.isMaximized(), callback)
  },

  /**
   * Calls `callback` with the current fullscreen state, then again whenever it
   * changes. Returns a function that stops listening. On macOS the traffic
   * lights hide in fullscreen, so the titlebar stops leaving room for them.
   */
  onFullscreenChange(callback: (fullscreen: boolean) => void): () => void {
    return watchOnResize((win) => win.isFullscreen(), callback)
  },
}

/**
 * Reports `read(window)` now and after every resize, until the returned
 * function is called. Tauri has no maximize or fullscreen event; both resize
 * the window, so a resize is the signal.
 */
function watchOnResize(
  read: (win: ReturnType<typeof getCurrentWindow>) => Promise<boolean>,
  callback: (value: boolean) => void,
): () => void {
  if (!isTauri) return () => undefined

  const win = getCurrentWindow()
  const report = () => read(win).then(callback, () => undefined)
  let stopped = false
  let unlisten: (() => void) | undefined
  report()
  win.onResized(report).then((fn) => {
    if (stopped) fn()
    else unlisten = fn
  })
  return () => {
    stopped = true
    unlisten?.()
  }
}
