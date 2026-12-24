import { afterEach, describe, expect, it, vi } from 'vitest'
import { callsTo, importAsTauri, importAsWeb, recordInvokes, resetTauri } from './tauri'

afterEach(resetTauri)

/** Loads window.ts as the Tauri app, with IPC and events mocked */
async function loadTauriWindow() {
  const { desktopWindow } = await importAsTauri(() => import('../window'))
  const { emit } = await import('@tauri-apps/api/event')
  const invoke = recordInvokes(() => undefined, { shouldMockEvents: true })
  /** What lib.rs does on a close request */
  const shellAsksToClose = () => emit('prepare-close')
  return { desktopWindow, invoke, shellAsksToClose }
}

describe('close handshake in the Tauri app', () => {
  it('runs the close handler, then confirms the close', async () => {
    const { desktopWindow, invoke, shellAsksToClose } = await loadTauriWindow()
    let finishSave!: () => void
    const save = vi.fn(() => new Promise<void>((resolve) => (finishSave = resolve)))
    desktopWindow.onCloseRequested(save)

    await shellAsksToClose()
    await vi.waitFor(() => expect(save).toHaveBeenCalledOnce())
    // Still saving: the window must stay open, and lib.rs must know to wait
    expect(callsTo(invoke, 'close_saving')).toHaveLength(1)
    expect(callsTo(invoke, 'confirm_close')).toHaveLength(0)

    finishSave()
    await vi.waitFor(() => expect(callsTo(invoke, 'confirm_close')).toHaveLength(1))
  })

  it('keeps the window open when the handler says so, and asks again next time', async () => {
    const { desktopWindow, invoke, shellAsksToClose } = await loadTauriWindow()
    const save = vi.fn().mockResolvedValueOnce(false).mockResolvedValueOnce(true)
    desktopWindow.onCloseRequested(save)

    await shellAsksToClose()
    await vi.waitFor(() => expect(callsTo(invoke, 'keep_open')).toHaveLength(1))
    expect(callsTo(invoke, 'confirm_close')).toHaveLength(0)

    await shellAsksToClose()
    await vi.waitFor(() => expect(callsTo(invoke, 'confirm_close')).toHaveLength(1))
    expect(callsTo(invoke, 'keep_open')).toHaveLength(1)
  })

  it('still closes when the handler itself breaks', async () => {
    const { desktopWindow, invoke, shellAsksToClose } = await loadTauriWindow()
    const consoleError = vi.spyOn(console, 'error').mockImplementation(() => undefined)
    desktopWindow.onCloseRequested(() => Promise.reject(new Error('broken')))

    await shellAsksToClose()
    await vi.waitFor(() => expect(callsTo(invoke, 'confirm_close')).toHaveLength(1))
    expect(consoleError).toHaveBeenCalled()
  })

  it('closes straight away once the handler is removed', async () => {
    const { desktopWindow, invoke, shellAsksToClose } = await loadTauriWindow()
    const save = vi.fn()
    const stop = desktopWindow.onCloseRequested(save)
    stop()

    await shellAsksToClose()
    await vi.waitFor(() => expect(callsTo(invoke, 'confirm_close')).toHaveLength(1))
    expect(save).not.toHaveBeenCalled()
  })

  it('keeps the newer handler when an older one is removed', async () => {
    const { desktopWindow, invoke, shellAsksToClose } = await loadTauriWindow()
    const older = vi.fn()
    const newer = vi.fn()
    const stopOlder = desktopWindow.onCloseRequested(older)
    desktopWindow.onCloseRequested(newer)
    stopOlder()

    await shellAsksToClose()
    await vi.waitFor(() => expect(callsTo(invoke, 'confirm_close')).toHaveLength(1))
    expect(newer).toHaveBeenCalledOnce()
    expect(older).not.toHaveBeenCalled()
  })

  it('listens for the close request only once', async () => {
    const { desktopWindow, invoke } = await loadTauriWindow()
    desktopWindow.onCloseRequested(vi.fn())
    desktopWindow.onCloseRequested(vi.fn())
    const listens = callsTo(invoke, 'plugin:event|listen').filter(([, args]) => args.event === 'prepare-close')
    expect(listens).toHaveLength(1)
  })

  it('asks the window to close rather than destroying it, so the handshake runs', async () => {
    const { desktopWindow, invoke } = await loadTauriWindow()
    await desktopWindow.requestClose()
    expect(callsTo(invoke, 'plugin:window|close')).toHaveLength(1)
    expect(callsTo(invoke, 'plugin:window|destroy')).toHaveLength(0)
  })
})

describe('window controls in the Tauri app', () => {
  it('maps each control to its window command', async () => {
    const { desktopWindow, invoke } = await loadTauriWindow()
    await desktopWindow.minimize()
    await desktopWindow.toggleMaximize()
    await desktopWindow.openDevtools()
    const commands = invoke.mock.calls.map(([cmd]) => cmd)
    expect(commands).toEqual(['plugin:window|minimize', 'plugin:window|toggle_maximize', 'open_devtools'])
  })

  it('toggles fullscreen from the current state', async () => {
    const { desktopWindow } = await importAsTauri(() => import('../window'))
    const invoke = recordInvokes((cmd) => (cmd === 'plugin:window|is_fullscreen' ? false : undefined))

    await desktopWindow.toggleFullscreen()

    expect(callsTo(invoke, 'plugin:window|set_fullscreen')[0][1]).toMatchObject({ value: true })
  })

  it('reports the maximized state now and after each resize, until stopped', async () => {
    const { desktopWindow } = await importAsTauri(() => import('../window'))
    const { emit } = await import('@tauri-apps/api/event')
    let maximized = false
    recordInvokes((cmd) => (cmd === 'plugin:window|is_maximized' ? maximized : undefined), { shouldMockEvents: true })
    const states: boolean[] = []

    const stop = desktopWindow.onMaximizedChange((value) => states.push(value))
    await vi.waitFor(() => expect(states).toEqual([false]))

    maximized = true
    await emit('tauri://resize', { width: 1920, height: 1080 })
    await vi.waitFor(() => expect(states).toEqual([false, true]))

    stop()
    maximized = false
    await emit('tauri://resize', { width: 1400, height: 900 })
    await new Promise((resolve) => setTimeout(resolve, 20))
    expect(states).toEqual([false, true])
  })

  it('reports the fullscreen state now and after each resize, until stopped', async () => {
    const { desktopWindow } = await importAsTauri(() => import('../window'))
    const { emit } = await import('@tauri-apps/api/event')
    let fullscreen = false
    recordInvokes((cmd) => (cmd === 'plugin:window|is_fullscreen' ? fullscreen : undefined), { shouldMockEvents: true })
    const states: boolean[] = []

    const stop = desktopWindow.onFullscreenChange((value) => states.push(value))
    await vi.waitFor(() => expect(states).toEqual([false]))

    fullscreen = true
    await emit('tauri://resize', { width: 1440, height: 900 })
    await vi.waitFor(() => expect(states).toEqual([false, true]))

    stop()
    fullscreen = false
    await emit('tauri://resize', { width: 1400, height: 756 })
    await new Promise((resolve) => setTimeout(resolve, 20))
    expect(states).toEqual([false, true])
  })
})

describe('window controls in the browser', () => {
  it('do nothing', async () => {
    const { desktopWindow } = await importAsWeb(() => import('../window'))
    const postMessage = vi.spyOn(window, 'postMessage')
    await desktopWindow.minimize()
    await desktopWindow.requestClose()
    const stop = desktopWindow.onCloseRequested(vi.fn())
    stop()
    expect(postMessage).not.toHaveBeenCalled()
  })
})
