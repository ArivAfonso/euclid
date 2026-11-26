import { afterEach, describe, expect, it, vi } from 'vitest'
import type { UpdateStatus } from '../updater'
import { importAsTauri, importAsWeb, recordInvokes, resetTauri } from './tauri'

vi.mock('@tauri-apps/plugin-updater', () => ({ check: vi.fn() }))
vi.mock('@tauri-apps/plugin-process', () => ({ relaunch: vi.fn() }))

afterEach(() => {
  resetTauri()
  vi.useRealTimers()
  vi.unstubAllEnvs()
})

type DownloadEvent = { event: 'Started'; data: { contentLength?: number } } | { event: 'Progress'; data: { chunkLength: number } } | { event: 'Finished' }

/** An `Update` from tauri-plugin-updater whose download sends `events` */
function fakeUpdate(events: DownloadEvent[] = [
  { event: 'Started', data: { contentLength: 200 } },
  { event: 'Progress', data: { chunkLength: 50 } },
  { event: 'Progress', data: { chunkLength: 50 } },
  { event: 'Progress', data: { chunkLength: 100 } },
  { event: 'Finished' },
]) {
  return {
    version: '0.2.0',
    date: '2026-11-20T10:00:00Z',
    body: 'Faster exports',
    download: vi.fn(async (onEvent: (event: DownloadEvent) => void) => events.forEach(onEvent)),
    install: vi.fn(async () => undefined),
    close: vi.fn(async () => undefined),
  }
}

async function setup() {
  const updaterModule = await importAsTauri(() => import('../updater'))
  const { check } = await import('@tauri-apps/plugin-updater')
  const { relaunch } = await import('@tauri-apps/plugin-process')
  // Swallows the updater's log writes
  recordInvokes()
  const updater = updaterModule.createTauriUpdater()
  const states: UpdateStatus[] = []
  updater.onStatus((status) => states.push(status))
  return { updaterModule, updater, states, check: vi.mocked(check), relaunch: vi.mocked(relaunch) }
}

describe('Tauri updater', () => {
  it('reports an available update', async () => {
    const { updater, states, check } = await setup()
    check.mockResolvedValue(fakeUpdate() as any)

    await expect(updater.check()).resolves.toEqual({ success: true, version: '0.2.0' })
    expect(states).toEqual([
      { state: 'checking' },
      { state: 'available', version: '0.2.0', releaseDate: '2026-11-20T10:00:00Z', releaseNotes: 'Faster exports' },
    ])
  })

  it('goes back to idle when there is no update', async () => {
    const { updater, states, check } = await setup()
    check.mockResolvedValue(null)

    await updater.check()
    expect(states.map((s) => s.state)).toEqual(['checking', 'idle'])
  })

  it('shows an error when a check the user asked for fails', async () => {
    const { updater, check } = await setup()
    check.mockRejectedValue(new Error('offline'))

    await expect(updater.check()).resolves.toEqual({ success: false, error: 'offline' })
    await expect(updater.getStatus()).resolves.toEqual({ state: 'error', error: 'offline' })
  })

  it('stays quiet when the background check fails', async () => {
    const { updater, states, check } = await setup()
    check.mockRejectedValue('404 Not Found')

    await updater.backgroundCheck()
    expect(states.map((s) => s.state)).toEqual(['checking', 'idle'])
  })

  it('reports download progress in whole percent, then downloaded', async () => {
    const { updater, states, check } = await setup()
    check.mockResolvedValue(fakeUpdate() as any)
    await updater.check()
    states.length = 0

    await expect(updater.download()).resolves.toEqual({ success: true })
    expect(states).toEqual([
      { state: 'downloading', version: '0.2.0', progress: 0 },
      { state: 'downloading', version: '0.2.0', progress: 25 },
      { state: 'downloading', version: '0.2.0', progress: 50 },
      { state: 'downloading', version: '0.2.0', progress: 100 },
      { state: 'downloaded', version: '0.2.0' },
    ])
  })

  it('leaves out progress when the server sends no size', async () => {
    const { updater, states, check } = await setup()
    check.mockResolvedValue(fakeUpdate([{ event: 'Started', data: {} }, { event: 'Progress', data: { chunkLength: 10 } }, { event: 'Finished' }]) as any)
    await updater.check()
    states.length = 0

    await updater.download()
    expect(states.slice(1, -1)).toEqual([{ state: 'downloading', version: '0.2.0' }])
  })

  it('shows an error when the download fails', async () => {
    const { updater, check } = await setup()
    const update = fakeUpdate()
    update.download.mockRejectedValue(new Error('signature mismatch'))
    check.mockResolvedValue(update as any)
    await updater.backgroundCheck()

    await expect(updater.download()).resolves.toEqual({ success: false, error: 'signature mismatch' })
    await expect(updater.getStatus()).resolves.toEqual({ state: 'error', error: 'signature mismatch' })
  })

  it('installs, then restarts the app', async () => {
    const { updater, check, relaunch } = await setup()
    const update = fakeUpdate()
    check.mockResolvedValue(update as any)
    await updater.check()
    await updater.download()

    await expect(updater.install()).resolves.toEqual({ success: true })
    expect(update.install).toHaveBeenCalledOnce()
    expect(relaunch).toHaveBeenCalledOnce()
    expect(update.install.mock.invocationCallOrder[0]).toBeLessThan(relaunch.mock.invocationCallOrder[0])
  })

  it('does not install before the download has finished', async () => {
    const { updater, check, relaunch } = await setup()
    const update = fakeUpdate()
    check.mockResolvedValue(update as any)
    await updater.check()

    await expect(updater.install()).resolves.toEqual({ success: false })
    expect(update.install).not.toHaveBeenCalled()
    expect(relaunch).not.toHaveBeenCalled()
  })

  it('releases the previous update when checking again', async () => {
    const { updater, check } = await setup()
    const first = fakeUpdate()
    check.mockResolvedValueOnce(first as any).mockResolvedValueOnce(null)
    await updater.check()
    await updater.check()
    expect(first.close).toHaveBeenCalledOnce()
  })

  it('stops notifying after unsubscribing', async () => {
    const { updater, check } = await setup()
    check.mockResolvedValue(null)
    const listener = vi.fn()
    const stop = updater.onStatus(listener)
    stop()
    await updater.check()
    expect(listener).not.toHaveBeenCalled()
  })
})

describe('background update check', () => {
  it('runs once, five seconds after it is scheduled', async () => {
    vi.useFakeTimers()
    vi.stubEnv('DEV', false)
    const { updaterModule, check } = await setup()
    check.mockResolvedValue(null)

    updaterModule.scheduleBackgroundUpdateCheck()
    updaterModule.scheduleBackgroundUpdateCheck()
    await vi.advanceTimersByTimeAsync(4999)
    expect(check).not.toHaveBeenCalled()
    await vi.advanceTimersByTimeAsync(1)
    expect(check).toHaveBeenCalledOnce()
    await vi.advanceTimersByTimeAsync(10_000)
    expect(check).toHaveBeenCalledOnce()
  })

  it('is skipped in dev builds', async () => {
    vi.useFakeTimers()
    vi.stubEnv('DEV', true)
    const { updaterModule, check } = await setup()

    updaterModule.scheduleBackgroundUpdateCheck()
    await vi.advanceTimersByTimeAsync(10_000)
    expect(check).not.toHaveBeenCalled()
  })
})

describe('getDesktopUpdater', () => {
  it('returns one shared updater in the Tauri app', async () => {
    const { getDesktopUpdater } = await importAsTauri(() => import('../updater'))
    expect(getDesktopUpdater()).toBeDefined()
    expect(getDesktopUpdater()).toBe(getDesktopUpdater())
  })

  it('returns nothing in the browser', async () => {
    const { getDesktopUpdater } = await importAsWeb(() => import('../updater'))
    expect(getDesktopUpdater()).toBeUndefined()
  })
})

describe('updateNeedsAdminPrompt', () => {
  const WEBVIEW2_UA =
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/142.0.0.0 Safari/537.36 Edg/142.0.0.0'
  const WKWEBVIEW_UA = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko)'

  it('is set in the Tauri app on Windows, where updates install for all users', async () => {
    vi.spyOn(navigator, 'userAgent', 'get').mockReturnValue(WEBVIEW2_UA)
    expect((await importAsTauri(() => import('../updater'))).updateNeedsAdminPrompt).toBe(true)
  })

  it('is not set on other systems or in the browser', async () => {
    const userAgent = vi.spyOn(navigator, 'userAgent', 'get').mockReturnValue(WKWEBVIEW_UA)
    expect((await importAsTauri(() => import('../updater'))).updateNeedsAdminPrompt).toBe(false)

    userAgent.mockReturnValue(WEBVIEW2_UA)
    expect((await importAsWeb(() => import('../updater'))).updateNeedsAdminPrompt).toBe(false)
  })
})
