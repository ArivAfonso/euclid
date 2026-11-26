/**
 * Test helpers for `src/platform/`: load a module as the Tauri app or the web
 * build sees it, and record the IPC calls it makes.
 */
import { vi } from 'vitest'
import { clearMocks, mockIPC, mockWindows } from '@tauri-apps/api/mocks'

type Respond = (cmd: string, args?: any) => unknown

/** env.ts reads `window.isTauri` once, when it loads, so each import starts fresh */
export async function importAsTauri<T>(load: () => Promise<T>): Promise<T> {
  ;(window as any).isTauri = true
  vi.resetModules()
  return load()
}

export async function importAsWeb<T>(load: () => Promise<T>): Promise<T> {
  delete (window as any).isTauri
  vi.resetModules()
  return load()
}

/**
 * Answers every `invoke` with `respond` and records the calls, including the
 * options (headers), which `mockIPC` alone doesn't pass on. Sets up the
 * current window as `main`.
 */
export function recordInvokes(respond: Respond = () => undefined, options?: { shouldMockEvents?: boolean }) {
  mockIPC(respond, options)
  mockWindows('main')
  return vi.spyOn((window as any).__TAURI_INTERNALS__, 'invoke') as unknown as ReturnType<
    typeof vi.fn<(cmd: string, args?: any, options?: any) => Promise<unknown>>
  >
}

export function resetTauri() {
  clearMocks()
  delete (window as any).isTauri
}

/** Calls of one command, ignoring the rest */
export const callsTo = (invoke: { mock: { calls: any[][] } }, cmd: string) =>
  invoke.mock.calls.filter(([name]) => name === cmd)
