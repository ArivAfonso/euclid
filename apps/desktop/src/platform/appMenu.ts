/**
 * The macOS menu bar. On macOS the app's commands live in the system menu
 * bar, as in any Mac app, rather than in the titlebar's dropdowns.
 * AppTitlebar describes each page's menus; this turns the description into
 * a native menu. Does nothing on Windows, Linux and in the browser.
 */
import { invoke } from '@tauri-apps/api/core'
import { CheckMenuItem, Menu, MenuItem, PredefinedMenuItem, Submenu } from '@tauri-apps/api/menu'
import { hasNativeWindowControls } from './env'

/** Items macOS implements itself (text editing, window management, app hiding) */
export type NativeMenuItem =
  | 'Undo'
  | 'Redo'
  | 'Cut'
  | 'Copy'
  | 'Paste'
  | 'Minimize'
  | 'Maximize'
  | 'Fullscreen'
  | 'CloseWindow'
  | 'Hide'
  | 'HideOthers'
  | 'ShowAll'
  | 'Services'
  | 'BringAllToFront'

export interface AppMenuCommand {
  /** Stable across updates: `update` finds the item by it */
  id: string
  text: string
  /** Accelerator, e.g. `CmdOrCtrl+Shift+S`. Only for combos the page doesn't already handle (see useCanvasHotkey). */
  accelerator?: string
  enabled?: boolean
  /** Shows a checkmark; the item toggles */
  checked?: boolean
  /**
   * SF Symbol shown beside it on macOS 26+, which gives the standard items
   * (Undo, Copy...) symbols by itself; without one this item sits bare among them.
   */
  symbol?: string
  action: () => unknown
}

export type AppMenuEntry = 'separator' | { native: NativeMenuItem } | { about: { name: string; version?: string } } | AppMenuCommand

export interface AppMenuSection {
  title: string
  /** `window` gets the macOS window list, `help` the Help search field */
  role?: 'window' | 'help'
  items: AppMenuEntry[]
}

export interface AppMenu {
  /** Applies changed text, enabled and checked states in place. Same ids as when built. */
  update(sections: AppMenuSection[]): Promise<void>
  /** Frees the menu's resources. The menu bar keeps showing it until another is set. */
  close(): Promise<void>
}

interface BuiltCommand {
  item: MenuItem | CheckMenuItem
  text: string
  enabled: boolean
  checked?: boolean
}

const isCommand = (entry: AppMenuEntry): entry is AppMenuCommand => typeof entry === 'object' && 'id' in entry

/** Only the latest `setAppMenu` call may install its menu; slower earlier builds are dropped */
let latestBuild = 0

/**
 * Builds the menu bar from `sections` and installs it. Resolves to a handle
 * for updating it, or `undefined` off macOS or when a newer call superseded
 * this one.
 */
export async function setAppMenu(sections: AppMenuSection[]): Promise<AppMenu | undefined> {
  if (!hasNativeWindowControls) return undefined
  const build = ++latestBuild

  const commands = new Map<string, BuiltCommand>()
  const resources: { close(): Promise<void> }[] = []
  const close = async () => {
    await Promise.allSettled(resources.map((resource) => resource.close()))
  }

  const buildEntry = async (entry: AppMenuEntry) => {
    if (entry === 'separator') return PredefinedMenuItem.new({ item: 'Separator' })
    if ('native' in entry) return PredefinedMenuItem.new({ item: entry.native })
    if ('about' in entry) return PredefinedMenuItem.new({ item: { About: entry.about } })

    const enabled = entry.enabled ?? true
    const action = () => {
      Promise.resolve()
        .then(entry.action)
        .catch((err) => console.error(`Menu command "${entry.text}" failed:`, err))
    }
    const item =
      entry.checked === undefined
        ? await MenuItem.new({ id: entry.id, text: entry.text, accelerator: entry.accelerator, enabled, action })
        : await CheckMenuItem.new({ id: entry.id, text: entry.text, accelerator: entry.accelerator, enabled, checked: entry.checked, action })
    commands.set(entry.id, { item, text: entry.text, enabled, checked: entry.checked })
    return item
  }

  const submenus: Submenu[] = []
  for (const section of sections) {
    const items = []
    for (const entry of section.items) {
      const item = await buildEntry(entry)
      resources.push(item)
      items.push(item)
    }
    const submenu = await Submenu.new({ text: section.title, items })
    resources.push(submenu)
    submenus.push(submenu)
  }
  const menu = await Menu.new({ items: submenus })
  resources.push(menu)

  if (build !== latestBuild) {
    await close()
    return undefined
  }

  await menu.setAsAppMenu()
  for (const [index, section] of sections.entries()) {
    if (section.role === 'window') await submenus[index].setAsWindowsMenuForNSApp()
    if (section.role === 'help') await submenus[index].setAsHelpMenuForNSApp()
  }

  // Tauri's menu API can't set SF Symbols; the app sets them on the installed menu (src-tauri/src/menu_symbols.rs)
  const symbols = sections.flatMap((section) =>
    section.items.filter(isCommand).filter((entry) => entry.symbol).map((entry) => ({ menu: section.title, item: entry.text, symbol: entry.symbol })))
  if (symbols.length) await invoke('set_menu_symbols', { symbols }).catch((err) => console.error('Menu symbols failed:', err))

  return {
    async update(next) {
      const updates: Promise<void>[] = []
      for (const entry of next.flatMap((section) => section.items).filter(isCommand)) {
        const built = commands.get(entry.id)
        if (!built) continue
        const enabled = entry.enabled ?? true
        if (entry.text !== built.text) {
          built.text = entry.text
          updates.push(built.item.setText(entry.text))
        }
        if (enabled !== built.enabled) {
          built.enabled = enabled
          updates.push(built.item.setEnabled(enabled))
        }
        if (entry.checked !== undefined && entry.checked !== built.checked && built.item instanceof CheckMenuItem) {
          built.checked = entry.checked
          updates.push(built.item.setChecked(entry.checked))
        }
      }
      await Promise.all(updates)
    },
    close,
  }
}
