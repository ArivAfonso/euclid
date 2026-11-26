/**
 * In-app updates (`desktop.updater` in docs/TAURI_MIGRATION_PLAN.md).
 *
 * A small state machine on top of tauri-plugin-updater, which
 * UpdateNotification.vue follows:
 *
 *   idle → checking → available → downloading → downloaded → (install)
 *
 * A check the app starts on its own fails silently back to `idle`. Once the
 * user has asked for something (Check, Download, Install), failures show as
 * `error`.
 *
 * The web build has no updater.
 */
import { check as checkForUpdate, type Update } from '@tauri-apps/plugin-updater'
import { relaunch } from '@tauri-apps/plugin-process'
import { isTauri, isWindows } from './env'
import { desktopLog } from './log'

/**
 * On Windows the app is installed for all users (`installMode: perMachine` in
 * tauri.conf.json), so installing an update needs admin rights and Windows
 * asks for them. The installer isn't code-signed, so that prompt names an
 * unknown publisher. The update toast warns about it before the app closes.
 */
export const updateNeedsAdminPrompt: boolean = isTauri && isWindows

export type UpdateState = 'idle' | 'checking' | 'available' | 'downloading' | 'downloaded' | 'error'

export interface UpdateStatus {
  state: UpdateState
  version?: string
  releaseDate?: string
  releaseNotes?: string
  /** 0–100, while downloading. Missing if the server didn't send a size. */
  progress?: number
  error?: string
}

export interface DesktopUpdater {
  getStatus(): Promise<UpdateStatus>
  check(): Promise<{ success: boolean; version?: string; error?: string }>
  download(): Promise<{ success: boolean; error?: string }>
  /** Quits, installs the downloaded update and restarts */
  install(): Promise<{ success: boolean }>
  /** Calls `callback` on every status change. Returns a function that stops it. */
  onStatus(callback: (status: UpdateStatus) => void): () => void
}

/** The first check waits this long after launch, so it doesn't compete with opening the project */
export const BACKGROUND_CHECK_DELAY_MS = 5000

const errorMessage = (err: unknown, fallback: string) =>
  (err instanceof Error ? err.message : typeof err === 'string' ? err : '') || fallback

export interface TauriUpdater extends DesktopUpdater {
  /** A check the user didn't ask for: failures go back to `idle` without showing */
  backgroundCheck(): Promise<{ success: boolean; version?: string; error?: string }>
}

export function createTauriUpdater(): TauriUpdater {
  let status: UpdateStatus = { state: 'idle' }
  let update: Update | null = null
  let userRequested = false
  const listeners = new Set<(status: UpdateStatus) => void>()

  const setStatus = (next: UpdateStatus) => {
    status = next
    const progress = next.progress !== undefined ? ` (${next.progress}%)` : ''
    const version = next.version ? ` → v${next.version}` : ''
    if (next.state !== 'downloading' || next.progress === 0) {
      desktopLog.info(`[Updater] ${next.state}${progress}${version}${next.error ? ` error: ${next.error}` : ''}`)
    }
    listeners.forEach((listener) => listener(next))
  }

  /** Errors the user didn't ask for (the background check) reset quietly to idle */
  const fail = (err: unknown, fallback: string) => {
    const message = errorMessage(err, fallback)
    desktopLog.error(`[Updater] ${message}`)
    setStatus(userRequested ? { state: 'error', error: message } : { state: 'idle' })
    userRequested = false
    return message
  }

  const runCheck = async (requested: boolean) => {
    if (status.state === 'checking' || status.state === 'downloading') {
      return { success: false, error: 'An update is already in progress' }
    }
    userRequested = requested
    setStatus({ state: 'checking' })
    try {
      const found = await checkForUpdate()
      // Release the previous check's resource before replacing it
      await update?.close().catch(() => undefined)
      update = found
      if (!found) {
        userRequested = false
        setStatus({ state: 'idle' })
        return { success: true }
      }
      setStatus({ state: 'available', version: found.version, releaseDate: found.date, releaseNotes: found.body })
      return { success: true, version: found.version }
    } catch (err) {
      return { success: false, error: fail(err, 'Check failed') }
    }
  }

  return {
    async getStatus() {
      return status
    },

    check: () => runCheck(true),

    backgroundCheck: () => runCheck(false),

    async download() {
      const pending = update
      if (!pending || status.state !== 'available') return { success: false, error: 'No update to download' }
      userRequested = true
      const version = pending.version
      let total = 0
      let received = 0
      setStatus({ state: 'downloading', version, progress: 0 })
      try {
        await pending.download((event) => {
          if (event.event === 'Started') {
            total = event.data.contentLength ?? 0
            if (!total) setStatus({ state: 'downloading', version })
          } else if (event.event === 'Progress') {
            received += event.data.chunkLength
            const progress = total ? Math.min(100, Math.round((received / total) * 100)) : undefined
            // Progress fires per chunk; only report whole-percent changes
            if (progress !== status.progress) setStatus({ state: 'downloading', version, progress })
          }
        })
        userRequested = false
        setStatus({ state: 'downloaded', version })
        return { success: true }
      } catch (err) {
        return { success: false, error: fail(err, 'Download failed') }
      }
    },

    async install() {
      const pending = update
      if (!pending || status.state !== 'downloaded') return { success: false }
      try {
        // Windows: runs the installer and exits; it restarts the app when done.
        // macOS and Linux: replaces the app in place, so restart it here.
        await pending.install()
        await relaunch()
        return { success: true }
      } catch (err) {
        userRequested = true
        fail(err, 'Install failed')
        return { success: false }
      }
    },

    onStatus(callback) {
      listeners.add(callback)
      return () => listeners.delete(callback)
    },
  }
}

let tauriUpdater: TauriUpdater | undefined
let backgroundCheckScheduled = false

const getTauriUpdater = () => (tauriUpdater ??= createTauriUpdater())

/** The app's updater, or `undefined` in the web build */
export function getDesktopUpdater(): DesktopUpdater | undefined {
  return isTauri ? getTauriUpdater() : undefined
}

/**
 * Checks for an update once, a few seconds after launch, without telling the
 * user unless there is one. Later calls do nothing. Dev builds skip it.
 */
export function scheduleBackgroundUpdateCheck(delayMs = BACKGROUND_CHECK_DELAY_MS) {
  if (!isTauri || backgroundCheckScheduled || import.meta.env.DEV) return
  backgroundCheckScheduled = true
  setTimeout(() => void getTauriUpdater().backgroundCheck(), delayMs)
}
