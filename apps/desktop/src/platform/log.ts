/**
 * Writes to the desktop app's log file (`desktop.log` in
 * docs/TAURI_MIGRATION_PLAN.md). In Tauri that's `euclid.log` from
 * tauri-plugin-log (see `log_plugin` in src-tauri/src/lib.rs). The web build
 * has no log file, so these do nothing there.
 *
 * Logging never throws: a failed write is dropped.
 */
import * as tauriLog from '@tauri-apps/plugin-log'
import { isTauri } from './env'

export type LogLevel = 'debug' | 'info' | 'warn' | 'error'

function describe(value: unknown): string {
  if (value instanceof Error) return value.stack || `${value.name}: ${value.message}`
  if (typeof value === 'string') return value
  try {
    return JSON.stringify(value)
  } catch {
    return String(value)
  }
}

/** One line: the message, then any extra arguments */
export function formatLogMessage(message: string, args: unknown[]): string {
  return [message, ...args.map(describe)].join(' ')
}

function write(level: LogLevel, message: string, args: unknown[]) {
  if (!isTauri) return
  tauriLog[level](formatLogMessage(message, args)).catch(() => undefined)
}

export const desktopLog = {
  debug: (message: string, ...args: unknown[]) => write('debug', message, args),
  info: (message: string, ...args: unknown[]) => write('info', message, args),
  warn: (message: string, ...args: unknown[]) => write('warn', message, args),
  error: (message: string, ...args: unknown[]) => write('error', message, args),
}

/**
 * Sends uncaught errors and unhandled promise rejections to the log file, so a
 * crash report from a user has something in it. Desktop builds only.
 */
export function logUncaughtErrors() {
  if (!isTauri) return
  window.addEventListener('error', (event) => {
    desktopLog.error('Uncaught error:', event.error ?? event.message)
  })
  window.addEventListener('unhandledrejection', (event) => {
    desktopLog.error('Unhandled promise rejection:', event.reason)
  })
}
