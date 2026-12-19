import { afterEach, describe, expect, it, vi } from 'vitest'
import { callsTo, importAsTauri, importAsWeb, recordInvokes, resetTauri } from './tauri'
import type { AppMenuSection } from '../appMenu'

const MAC_USER_AGENT = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko)'
const realUserAgent = navigator.userAgent

function setUserAgent(value: string) {
  Object.defineProperty(navigator, 'userAgent', { value, configurable: true })
}

afterEach(() => {
  resetTauri()
  setUserAgent(realUserAgent)
})

/** Loads appMenu.ts as the macOS app, answering menu IPC with fresh resource ids */
async function loadMacAppMenu() {
  setUserAgent(MAC_USER_AGENT)
  const module = await importAsTauri(() => import('../appMenu'))
  let rid = 0
  const invoke = recordInvokes((cmd, args) => (cmd === 'plugin:menu|new' ? [++rid, args?.options?.id ?? `item-${rid}`] : undefined))
  return { ...module, invoke }
}

const sections = (rulers: boolean, snap: boolean): AppMenuSection[] => [
  { title: 'Euclid', items: [{ id: 'quit', text: 'Quit Euclid', accelerator: 'CmdOrCtrl+Q', action: vi.fn() }] },
  {
    title: 'View',
    items: [
      { id: 'rulers', text: rulers ? 'Hide Rulers' : 'Show Rulers', action: vi.fn() },
      'separator',
      { id: 'snap', text: 'Snap to Grid', checked: snap, action: vi.fn() },
      { native: 'Fullscreen' },
    ],
  },
  { title: 'Window', role: 'window', items: [{ native: 'Minimize' }] },
]

describe('macOS menu bar', () => {
  it('builds the menu and installs it as the app menu', async () => {
    const { setAppMenu, invoke } = await loadMacAppMenu()

    const menu = await setAppMenu(sections(true, false))

    expect(menu).toBeDefined()
    const created = callsTo(invoke, 'plugin:menu|new').map(([, args]) => args.kind)
    expect(created.filter((kind: string) => kind === 'Submenu')).toHaveLength(3)
    expect(created.filter((kind: string) => kind === 'Check')).toHaveLength(1)
    expect(created.at(-1)).toBe('Menu')
    expect(callsTo(invoke, 'plugin:menu|set_as_app_menu')).toHaveLength(1)
    expect(callsTo(invoke, 'plugin:menu|set_as_windows_menu_for_nsapp')).toHaveLength(1)
  })

  it('asks the app to set SF Symbols on the commands that name one, after installing the menu', async () => {
    const { setAppMenu, invoke } = await loadMacAppMenu()
    const withSymbols = sections(true, false)
    Object.assign(withSymbols[1].items[0] as object, { symbol: 'ruler' })

    await setAppMenu(withSymbols)

    const order = invoke.mock.calls.map(([cmd]) => cmd)
    expect(order.indexOf('set_menu_symbols')).toBeGreaterThan(order.indexOf('plugin:menu|set_as_app_menu'))
    expect(callsTo(invoke, 'set_menu_symbols').map(([, args]) => args.symbols)).toEqual([
      [{ menu: 'View', item: 'Hide Rulers', symbol: 'ruler' }],
    ])
  })

  it('skips the symbols call when no command names one', async () => {
    const { setAppMenu, invoke } = await loadMacAppMenu()
    await setAppMenu(sections(true, false))
    expect(callsTo(invoke, 'set_menu_symbols')).toHaveLength(0)
  })

  it('updates only what changed, in place', async () => {
    const { setAppMenu, invoke } = await loadMacAppMenu()
    const menu = await setAppMenu(sections(true, false))
    invoke.mockClear()

    await menu!.update(sections(false, false))
    expect(callsTo(invoke, 'plugin:menu|set_text').map(([, args]) => args.text)).toEqual(['Show Rulers'])
    expect(callsTo(invoke, 'plugin:menu|set_checked')).toHaveLength(0)

    await menu!.update(sections(false, true))
    expect(callsTo(invoke, 'plugin:menu|set_checked').map(([, args]) => args.checked)).toEqual([true])
    expect(callsTo(invoke, 'plugin:menu|new')).toHaveLength(0)
  })

  it('drops a build that a newer one superseded', async () => {
    const { setAppMenu, invoke } = await loadMacAppMenu()

    const [first, second] = await Promise.all([setAppMenu(sections(true, false)), setAppMenu(sections(false, false))])

    expect(first).toBeUndefined()
    expect(second).toBeDefined()
    expect(callsTo(invoke, 'plugin:menu|set_as_app_menu')).toHaveLength(1)
  })
})

describe('menu bar elsewhere', () => {
  it('does nothing on Windows', async () => {
    setUserAgent('Mozilla/5.0 (Windows NT 10.0; Win64; x64)')
    const { setAppMenu } = await importAsTauri(() => import('../appMenu'))
    const invoke = recordInvokes()

    expect(await setAppMenu(sections(true, false))).toBeUndefined()
    expect(invoke).not.toHaveBeenCalled()
  })

  it('does nothing in the browser', async () => {
    setUserAgent(MAC_USER_AGENT)
    const { setAppMenu } = await importAsWeb(() => import('../appMenu'))
    expect(await setAppMenu(sections(true, false))).toBeUndefined()
  })
})
