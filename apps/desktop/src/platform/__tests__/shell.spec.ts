/** Logging, external links and version info */
import { afterEach, describe, expect, it, vi } from 'vitest'
import { callsTo, importAsTauri, importAsWeb, recordInvokes, resetTauri } from './tauri'

afterEach(resetTauri)

describe('desktopLog', () => {
  it('formats extra arguments onto one line', async () => {
    const { formatLogMessage } = await importAsWeb(() => import('../log'))
    const err = new Error('boom')
    err.stack = 'Error: boom\n    at save'
    expect(formatLogMessage('Export failed', [{ format: 'png' }, err, 3])).toBe(
      'Export failed {"format":"png"} Error: boom\n    at save 3',
    )
  })

  it('writes to the log file through the log plugin in the Tauri app', async () => {
    const { desktopLog } = await importAsTauri(() => import('../log'))
    const invoke = recordInvokes()

    desktopLog.error('Save failed', { project: 'p1' })

    await vi.waitFor(() => expect(callsTo(invoke, 'plugin:log|log')).toHaveLength(1))
    const [[, args]] = callsTo(invoke, 'plugin:log|log')
    expect(args.message).toBe('Save failed {"project":"p1"}')
    expect(args.level).toBe(5) // LogLevel.Error
  })

  it('logs uncaught errors in the Tauri app', async () => {
    const { logUncaughtErrors } = await importAsTauri(() => import('../log'))
    const invoke = recordInvokes()
    logUncaughtErrors()

    window.dispatchEvent(new ErrorEvent('error', { error: new Error('render crashed'), message: 'render crashed' }))

    await vi.waitFor(() => expect(callsTo(invoke, 'plugin:log|log').length).toBeGreaterThan(0))
    const messages = callsTo(invoke, 'plugin:log|log').map(([, args]) => args.message)
    expect(messages.some((message: string) => message.includes('render crashed'))).toBe(true)
  })

  it('does nothing in the browser', async () => {
    const { desktopLog } = await importAsWeb(() => import('../log'))
    expect(() => desktopLog.info('hello')).not.toThrow()
  })
})

describe('openExternal', () => {
  it('opens web, email and phone links through the opener plugin in the Tauri app', async () => {
    const { openExternal } = await importAsTauri(() => import('../external'))
    const invoke = recordInvokes()

    await openExternal('https://example.com/a')
    await openExternal('mailto:team@example.com')
    await openExternal('tel:+15551234')

    expect(callsTo(invoke, 'plugin:opener|open_url').map(([, args]) => args.url)).toEqual([
      'https://example.com/a',
      'mailto:team@example.com',
      'tel:+15551234',
    ])
  })

  it('ignores every other kind of link', async () => {
    const { openExternal } = await importAsTauri(() => import('../external'))
    const invoke = recordInvokes()

    await openExternal('javascript:alert(1)')
    await openExternal('file:///C:/Windows/system.ini')
    await openExternal('#/projects')
    await openExternal('https:example.com')

    expect(callsTo(invoke, 'plugin:opener|open_url')).toHaveLength(0)
  })

  it('opens a new tab in the browser', async () => {
    const { openExternal } = await importAsWeb(() => import('../external'))
    const open = vi.spyOn(window, 'open').mockImplementation(() => null)

    await openExternal('https://example.com')
    await openExternal('javascript:alert(1)')

    expect(open).toHaveBeenCalledOnce()
    expect(open).toHaveBeenCalledWith('https://example.com', '_blank', 'noopener,noreferrer')
  })
})

describe('getAppInfo', () => {
  it('reports the Tauri and webview versions', async () => {
    const { getAppInfo } = await importAsTauri(() => import('../appInfo'))
    recordInvokes((cmd) =>
      cmd === 'app_info'
        ? { version: '0.2.0', tauriVersion: '2.12.5', webviewVersion: '142.0.3595.53', os: 'windows', arch: 'x86_64' }
        : undefined,
    )

    await expect(getAppInfo()).resolves.toEqual({
      shell: 'Tauri',
      appVersion: '0.2.0',
      versions: [
        ['Tauri', '2.12.5'],
        ['WebView2', '142.0.3595.53'],
        ['OS', 'windows (x86_64)'],
      ],
    })
  })

  it('names WebKit on macOS and copes with an unknown webview version', async () => {
    const { getAppInfo } = await importAsTauri(() => import('../appInfo'))
    recordInvokes(() => ({ version: '0.2.0', tauriVersion: '2.12.5', webviewVersion: null, os: 'macos', arch: 'aarch64' }))

    const info = await getAppInfo()
    expect(info.versions[1]).toEqual(['WebKit', 'Unknown'])
  })

  it('reports a web browser outside the desktop app', async () => {
    const { getAppInfo } = await importAsWeb(() => import('../appInfo'))
    await expect(getAppInfo()).resolves.toEqual({ shell: 'Web Browser', versions: [] })
  })
})

describe('printing', () => {
  it('is off in the Tauri app', async () => {
    const { default: usePrintDialog } = await importAsTauri(() => import('@/hooks/usePrintDialog'))
    const { printDialogOpen, openPrintDialog, printingAvailable } = usePrintDialog()
    openPrintDialog()
    expect(printingAvailable).toBe(false)
    expect(printDialogOpen.value).toBe(false)
  })

  it('still opens the print dialog in the browser', async () => {
    const { default: usePrintDialog } = await importAsWeb(() => import('@/hooks/usePrintDialog'))
    const { printDialogOpen, openPrintDialog, printingAvailable } = usePrintDialog()
    openPrintDialog()
    expect(printingAvailable).toBe(true)
    expect(printDialogOpen.value).toBe(true)
  })
})
