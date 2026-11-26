/**
 * Smoke test for the Tauri desktop app. Run with `npm run test:e2e:tauri`,
 * which builds the app first (see playwright.tauri.config.ts).
 *
 * Each test launches the real app with a fresh WebView2 profile and drives it
 * over the DevTools Protocol. IPC calls go through `__TAURI_INTERNALS__`, the
 * same bridge `@tauri-apps/api` uses, so they pass the same capability checks
 * as the app's own calls. `src/platform/__tests__` covers the TypeScript side.
 */
import { spawn, type ChildProcess } from 'node:child_process'
import fs from 'node:fs'
import net from 'node:net'
import os from 'node:os'
import path from 'node:path'
import { chromium, expect, test, type Browser, type Page } from '@playwright/test'
import { ONBOARDING_KEY, openLeftPanel, readStoredProjects, waitForEditor } from '../web/helpers'

const appRoot = path.resolve(__dirname, '../..')
const exe = path.join(appRoot, 'src-tauri/target/debug/Euclid.exe')
const { version } = JSON.parse(fs.readFileSync(path.join(appRoot, 'package.json'), 'utf8'))

/**
 * Where the app is served from. localStorage and IndexedDB belong to this
 * origin, so if it ever changes every user's projects disappear (decision 4 in
 * docs/TAURI_MIGRATION_PLAN.md).
 */
const APP_ORIGIN = 'http://tauri.localhost'

/** `euclid.log` (lib.rs, `log_plugin`) */
const logFile = path.join(process.env.LOCALAPPDATA ?? os.homedir(), 'com.euclid.app', 'logs', 'euclid.log')

/** lib.rs logs this when the renderer doesn't answer `prepare-close` within 4 s */
const CLOSE_TIMEOUT_LOG = 'did not confirm the close in time'

interface RunningApp {
  child: ChildProcess
  browser: Browser
  page: Page
  endpoint: string
  exited: Promise<void>
}

type InvokeResult = { ok: true; value: unknown } | { ok: false; error: string }

const freePort = () =>
  new Promise<number>((resolve, reject) => {
    const server = net.createServer()
    server.on('error', reject)
    server.listen(0, '127.0.0.1', () => {
      const { port } = server.address() as net.AddressInfo
      server.close(() => resolve(port))
    })
  })

const endpointUp = async (endpoint: string) => {
  try {
    return (await fetch(`${endpoint}/json/version`)).ok
  } catch {
    return false
  }
}

/** Starts the app with its DevTools endpoint open and returns its page */
async function launchApp(profileDir: string): Promise<RunningApp> {
  const port = await freePort()
  const endpoint = `http://127.0.0.1:${port}`
  const child = spawn(exe, [], {
    env: {
      ...process.env,
      WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS: `--remote-debugging-port=${port}`,
      // Keeps test data out of the developer's own profile
      WEBVIEW2_USER_DATA_FOLDER: profileDir,
    },
    stdio: 'ignore',
  })
  const exited = new Promise<void>((resolve) => child.once('exit', () => resolve()))

  await expect.poll(() => endpointUp(endpoint), { timeout: 30_000, message: 'WebView2 DevTools endpoint' }).toBe(true)
  const browser = await chromium.connectOverCDP(endpoint)

  let page: Page | undefined
  await expect
    .poll(
      () => {
        page = browser
          .contexts()
          .flatMap((context) => context.pages())
          .find((candidate) => candidate.url().startsWith(APP_ORIGIN))
        return !!page
      },
      { timeout: 30_000, message: 'app page' },
    )
    .toBe(true)
  await page!.waitForLoadState('domcontentloaded')
  return { child, browser, page: page!, endpoint, exited }
}

const delay = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

const isRunning = (app: RunningApp) => app.child.exitCode === null && app.child.signalCode === null

/**
 * Closes the window the way the titlebar's Close button, the OS close button
 * and Alt+F4 do: the app asks the page to save, then closes. Doesn't wait.
 */
const requestClose = (page: Page) =>
  page.evaluate(() => {
    void (window as any).__TAURI_INTERNALS__.invoke('plugin:window|close', { label: 'main' })
  })

/**
 * Waits until the app and its WebView2 processes are gone. WebView2 won't
 * start a second app on a profile that a closing one still holds.
 */
async function waitForShutdown(app: RunningApp) {
  await app.exited
  await expect.poll(() => endpointUp(app.endpoint), { timeout: 15_000, message: 'WebView2 shutdown' }).toBe(false)
  await app.browser.close().catch(() => undefined)
}

/**
 * Ends the app through the normal close, so WebView2 shuts down cleanly.
 * Killing euclid.exe leaves WebView2's processes holding the profile for a
 * while, so that's only the fallback.
 */
async function stopApp(app: RunningApp | undefined) {
  if (!app) return
  if (isRunning(app)) {
    await requestClose(app.page).catch(() => undefined)
    const closed = await Promise.race([app.exited.then(() => true), delay(10_000).then(() => false)])
    if (!closed) app.child.kill()
  }
  await waitForShutdown(app).catch(() => undefined)
}

/** Deletes a test profile once WebView2 lets go of it. Cleanup never fails a test. */
async function removeProfile(dir: string) {
  const deadline = Date.now() + 30_000
  for (;;) {
    try {
      fs.rmSync(dir, { recursive: true, force: true })
      return
    } catch (err) {
      if (Date.now() > deadline) {
        console.warn(`Could not delete the test profile ${dir}: ${err}`)
        return
      }
      await delay(500)
    }
  }
}

/** Calls a Tauri command from the page; never throws */
const invoke = (page: Page, cmd: string, args: Record<string, unknown> = {}) =>
  page.evaluate(
    async ([command, payload]) => {
      try {
        return { ok: true, value: await (window as any).__TAURI_INTERNALS__.invoke(command, payload) }
      } catch (err) {
        return { ok: false, error: String(err) }
      }
    },
    [cmd, args] as const,
  ) as Promise<InvokeResult>

/** Calls a Tauri command that must succeed, and returns its result */
const call = async <T = unknown>(page: Page, cmd: string, args?: Record<string, unknown>) => {
  const result = await invoke(page, cmd, args)
  if (!result.ok) throw new Error(`${cmd} failed: ${result.error}`)
  return result.value as T
}

const readLog = () => (fs.existsSync(logFile) ? fs.readFileSync(logFile, 'utf8') : '')

test.describe('tauri app', () => {
  test.skip(process.platform !== 'win32', 'Only WebView2 (Windows) has a DevTools endpoint to attach to')

  let profileDir: string
  let app: RunningApp | undefined

  test.beforeAll(() => {
    if (!fs.existsSync(exe)) {
      throw new Error(`Missing ${exe}. Run "npm run test:e2e:tauri", which builds it first.`)
    }
  })

  test.beforeEach(() => {
    profileDir = fs.mkdtempSync(path.join(os.tmpdir(), 'euclid-e2e-'))
  })

  test.afterEach(async () => {
    await stopApp(app)
    app = undefined
    await removeProfile(profileDir)
  })

  test('opens one window on the Projects page, served from the app bundle', async () => {
    app = await launchApp(profileDir)
    const { page, browser } = app

    await expect(page.locator('#app')).toBeVisible()
    await expect.poll(() => page.url()).toBe(`${APP_ORIGIN}/#/projects`)
    expect(await page.evaluate(() => (window as any).isTauri)).toBe(true)

    const appPages = browser
      .contexts()
      .flatMap((context) => context.pages())
      .filter((candidate) => candidate.url().startsWith(APP_ORIGIN))
    expect(appPages).toHaveLength(1)

    // The window starts hidden and is shown once the page has painted
    await expect.poll(() => call(page, 'plugin:window|is_visible', { label: 'main' })).toBe(true)
  })

  test('window controls round-trip through the window API', async () => {
    app = await launchApp(profileDir)
    const { page } = app
    const isMaximized = () => call<boolean>(page, 'plugin:window|is_maximized', { label: 'main' })

    expect(await isMaximized()).toBe(false)
    await call(page, 'plugin:window|toggle_maximize', { label: 'main' })
    await expect.poll(isMaximized).toBe(true)
    await call(page, 'plugin:window|toggle_maximize', { label: 'main' })
    await expect.poll(isMaximized).toBe(false)
  })

  test("app commands answer, and commands outside the capability don't", async () => {
    app = await launchApp(profileDir)
    const { page } = app

    const info = await call<Record<string, string>>(page, 'app_info')
    expect(info).toMatchObject({ version, os: 'windows' })
    expect(info.tauriVersion).toMatch(/^2\./)
    expect(info.webviewVersion).toBeTruthy()

    // The file commands are allowed. Called without their options they fail
    // before any dialog opens.
    expect(await invoke(page, 'save_file_dialog')).toEqual({ ok: false, error: 'missing save options' })
    const open = await invoke(page, 'open_file_dialog')
    expect(open.ok).toBe(false)
    expect(!open.ok && open.error).toContain('filters')

    // Not in capabilities/default.json
    const setTitle = await invoke(page, 'plugin:window|set_title', { label: 'main', value: 'nope' })
    expect(setTitle.ok).toBe(false)
    expect(!setTitle.ok && setTitle.error).toMatch(/not allowed/i)
  })

  test('renderer logs reach euclid.log', async () => {
    app = await launchApp(profileDir)
    const marker = `e2e log check ${Date.now()}`

    // What desktopLog.info sends (src/platform/log.ts)
    await call(app.page, 'plugin:log|log', { level: 3, message: marker, location: 'e2e/tauri/smoke.spec.ts' })

    await expect.poll(() => readLog().includes(marker), { message: `"${marker}" in ${logFile}` }).toBe(true)
  })

  test('the updater is allowed to check for updates', async () => {
    app = await launchApp(profileDir)

    // Any answer will do (an update, no update, or a network error) except a
    // refused permission: the test shouldn't depend on GitHub's state.
    const result = await invoke(app.page, 'plugin:updater|check', { timeout: 15_000 })
    if (!result.ok) expect(result.error).not.toMatch(/not allowed|plugin updater not found/i)
  })

  test('closing saves the open project, which is still there after a restart', async () => {
    app = await launchApp(profileDir)
    let { page } = app

    // Skip the first-run tour, which covers the page
    await page.evaluate((key) => localStorage.setItem(key, 'true'), ONBOARDING_KEY)
    await page.reload()

    await page.locator('[data-onboarding="new-project-btn"]:visible').first().click()
    const dialog = page.getByRole('dialog')
    await expect(dialog).toBeVisible()
    await dialog.getByPlaceholder('My Project').fill('Survives Restart')
    await dialog.getByRole('button', { name: 'Create' }).click()
    await waitForEditor(page)

    await openLeftPanel(page, 'pages')
    await page.locator('button[title="Add New Page"]').click()
    await expect(page.getByText('2/2', { exact: true })).toBeVisible()
    // Saving is manual, so the second page isn't stored yet
    expect((await readStoredProjects(page))[0]?.canvasData).toHaveLength(1)

    const logBefore = readLog().length
    await requestClose(page)
    await waitForShutdown(app)
    expect(readLog().slice(logBefore)).not.toContain(CLOSE_TIMEOUT_LOG)

    app = await launchApp(profileDir)
    page = app.page
    await expect(page.locator('.project-card-name')).toHaveText('Survives Restart')
    expect((await readStoredProjects(page))[0]?.canvasData).toHaveLength(2)
  })
})
