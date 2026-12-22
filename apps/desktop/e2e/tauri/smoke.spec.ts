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

/** What one launch left behind, for the error message and the report */
interface Launch {
  pid: number | undefined
  port: number
  profileDir: string
  startedAt: number
  /** The tail of the app's stdout and stderr (debug builds log there, and panics go to stderr) */
  output: string
  exit?: { code: number | null; signal: NodeJS.Signals | null }
  spawnError?: Error
  /** Length of euclid.log when the launch started, so only this launch's lines are shown */
  logOffset: number
}

/** How much of the app's output to keep: the end is where a crash shows */
const OUTPUT_LIMIT = 64 * 1024

/** Every launch in the current test (the restart test launches twice) */
let launches: Launch[] = []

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

const tail = (text: string, max: number) => (text.length > max ? `…${text.slice(-max)}` : text)

/**
 * Whether WebView2 got as far as listening for DevTools. Chromium writes
 * DevToolsActivePort (the port, then the browser target's path) into its user
 * data folder once it listens; WebView2 keeps that folder in EBWebView. No file
 * means the --remote-debugging-port switch didn't take effect.
 */
function devToolsActivePort(profileDir: string): string {
  for (const file of [path.join(profileDir, 'EBWebView', 'DevToolsActivePort'), path.join(profileDir, 'DevToolsActivePort')]) {
    if (fs.existsSync(file)) {
      const [port, target] = fs.readFileSync(file, 'utf8').split(/\r?\n/)
      return `${file}: port ${port}, target ${target || '(none)'}`
    }
  }
  return 'none written (WebView2 is not listening for DevTools)'
}

/** The test profile's contents, two levels deep: shows whether WebView2 used it at all */
function listProfile(profileDir: string): string {
  if (!fs.existsSync(profileDir)) return '(gone)'
  try {
    const top = fs.readdirSync(profileDir, { withFileTypes: true })
    if (!top.length) return '(empty: WebView2 never used it)'
    return top
      .map((entry) => {
        if (!entry.isDirectory()) return entry.name
        const children = fs.readdirSync(path.join(profileDir, entry.name))
        return `${entry.name}/ ${children.slice(0, 40).join(', ')}${children.length > 40 ? ', …' : ''}`
      })
      .join('\n')
  } catch (err) {
    return `(could not read: ${err})`
  }
}

/** Everything known about a launch, for an error message or the report */
function describeLaunch(launch: Launch, { outputChars = OUTPUT_LIMIT } = {}): string {
  const seconds = ((Date.now() - launch.startedAt) / 1000).toFixed(1)
  const state = launch.spawnError
    ? `failed to start: ${launch.spawnError.message}`
    : launch.exit
      ? `exited after ${seconds}s with code ${launch.exit.code}${launch.exit.signal ? `, signal ${launch.exit.signal}` : ''}`
      : `still running after ${seconds}s`
  const log = readLog().slice(launch.logOffset)
  return [
    `exe: ${exe}`,
    `pid: ${launch.pid ?? 'none'}, DevTools port: ${launch.port}`,
    `app: ${state}`,
    `profile: ${launch.profileDir}`,
    `DevToolsActivePort: ${devToolsActivePort(launch.profileDir)}`,
    '',
    '── profile contents ──',
    listProfile(launch.profileDir),
    '',
    '── app stdout/stderr ──',
    launch.output ? tail(launch.output, outputChars) : '(nothing)',
    '',
    `── ${logFile} (this launch) ──`,
    log ? tail(log, outputChars) : '(nothing)',
  ].join('\n')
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
    // Piped, not ignored: when the app dies on startup its output says why.
    // Reading it also keeps the pipes drained, so the app never blocks on them.
    stdio: ['ignore', 'pipe', 'pipe'],
  })
  const launch: Launch = { pid: child.pid, port, profileDir, startedAt: Date.now(), output: '', logOffset: readLog().length }
  launches.push(launch)
  const record = (chunk: Buffer) => {
    launch.output = (launch.output + chunk.toString('utf8')).slice(-OUTPUT_LIMIT)
  }
  child.stdout?.on('data', record)
  child.stderr?.on('data', record)
  // Without a listener a failed spawn would crash the worker instead of failing the test
  child.once('error', (err) => {
    launch.spawnError = err
  })
  const exited = new Promise<void>((resolve) => {
    child.once('exit', (code, signal) => {
      launch.exit = { code, signal }
      resolve()
    })
    child.once('error', () => resolve())
  })

  const fail = async (reason: string): Promise<never> => {
    // Don't leave it running: it would hold the profile and the port
    if (!launch.exit && !launch.spawnError) child.kill()
    throw new Error(`${reason}\n\n${describeLaunch(launch, { outputChars: 4000 })}`)
  }

  // Wait for the endpoint, but stop as soon as the app is gone: no point
  // waiting out the timeout for a process that has already exited
  const deadline = Date.now() + 30_000
  for (;;) {
    if (launch.spawnError) return fail('The app could not be started.')
    if (launch.exit) return fail('The app exited before its WebView2 DevTools endpoint came up.')
    if (await endpointUp(endpoint)) break
    if (Date.now() > deadline) return fail(`The WebView2 DevTools endpoint (${endpoint}) did not come up within 30s.`)
    await delay(250)
  }

  let browser: Browser
  try {
    browser = await chromium.connectOverCDP(endpoint)
  } catch (err) {
    return fail(`Could not attach to ${endpoint}: ${err instanceof Error ? err.message : err}`)
  }

  let page: Page | undefined
  const pageDeadline = Date.now() + 30_000
  for (;;) {
    page = browser
      .contexts()
      .flatMap((context) => context.pages())
      .find((candidate) => candidate.url().startsWith(APP_ORIGIN))
    if (page) break
    if (launch.exit) {
      await browser.close().catch(() => undefined)
      return fail(`The app exited before a page from ${APP_ORIGIN} opened.`)
    }
    if (Date.now() > pageDeadline) {
      const urls = browser.contexts().flatMap((context) => context.pages().map((candidate) => candidate.url()))
      await browser.close().catch(() => undefined)
      return fail(`No page from ${APP_ORIGIN} within 30s. Open pages: ${urls.length ? urls.join(', ') : 'none'}`)
    }
    await delay(250)
  }
  await page.waitForLoadState('domcontentloaded')
  return { child, browser, page, endpoint, exited }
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
      const dir = path.dirname(exe)
      const found = fs.existsSync(dir) ? fs.readdirSync(dir).filter((name) => name.toLowerCase().endsWith('.exe')) : []
      throw new Error(
        `Missing ${exe}. Run "npm run test:e2e:tauri", which builds it first.\n` +
          (fs.existsSync(dir) ? `.exe files in ${dir}: ${found.length ? found.join(', ') : 'none'}` : `${dir} does not exist`),
      )
    }
  })

  test.beforeEach(() => {
    profileDir = fs.mkdtempSync(path.join(os.tmpdir(), 'euclid-e2e-'))
    launches = []
  })

  test.afterEach(async ({}, testInfo) => {
    await stopApp(app)
    app = undefined
    // On a failure, put each launch's output and log in the report
    if (testInfo.status !== testInfo.expectedStatus) {
      for (const [index, launch] of launches.entries()) {
        await testInfo.attach(`app launch ${index + 1}`, { body: describeLaunch(launch), contentType: 'text/plain' })
      }
    }
    launches = []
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
