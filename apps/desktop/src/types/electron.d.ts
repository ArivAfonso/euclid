// Electron API types for renderer process
export interface ElectronLogger {
  debug: (message: string, ...args: unknown[]) => void;
  info: (message: string, ...args: unknown[]) => void;
  warn: (message: string, ...args: unknown[]) => void;
  error: (message: string, ...args: unknown[]) => void;
}

export interface ElectronAPI {
  platform: string;
  versions: {
    node: string;
    chrome: string;
    electron: string;
  };
  window: {
    minimize: () => void;
    maximize: () => void;
    close: () => void;
    fullscreen: () => void;
    devtools: () => void;
    onMaximized: (callback: (maximized: boolean) => void) => void;
  };
  fs: {
    saveJsonFile: (fileName: string, content: string) => Promise<{
      success: boolean;
      path?: string;
      error?: string;
    }>;
    saveJsonFileDialog: (defaultName: string, content: string) => Promise<{
      success: boolean;
      path?: string;
      error?: string;
      canceled?: boolean;
    }>;
    openPptxDialog: () => Promise<{
      success: boolean;
      data?: string;
      name?: string;
      path?: string;
      error?: string;
      canceled?: boolean;
    }>;
    savePptxDialog: (defaultName: string, base64Data: string) => Promise<{
      success: boolean;
      path?: string;
      error?: string;
      canceled?: boolean;
    }>;
  };
  log: ElectronLogger;
  /** Register a callback for when the main process sends prepare-close (OS X button / Alt+F4). Save and call confirmClose(). */
  onPrepareClose: (callback: () => void) => void;
  /** Confirm the renderer is ready to close — main process will destroy the window. */
  confirmClose: () => void;
  /** Printing (desktop app only) */
  print: {
    /** Printers the OS knows about */
    getPrinters: () => Promise<PrinterSummary[]>;
    /** Prints an HTML document whose images are named page-1.png, page-2.png, … in `images` order */
    printDocument: (payload: { html: string; images: ArrayBuffer[]; settings: PrintSettings }) => Promise<PrintResult>;
  };
  /** Auto-updater API */
  updater: {
    getStatus: () => Promise<UpdateStatus>;
    check: () => Promise<{ success: boolean; version?: string; error?: string }>;
    download: () => Promise<{ success: boolean; error?: string }>;
    install: () => Promise<{ success: boolean }>;
    onStatus: (callback: (status: UpdateStatus) => void) => () => void;
  };
}

export interface PrinterSummary {
  name: string;
  displayName: string;
  isDefault: boolean;
}

export type PrintDuplexMode = 'simplex' | 'longEdge' | 'shortEdge';

export interface PrintSettings {
  /** Printer name; empty for the system default */
  printer: string;
  copies: number;
  collate: boolean;
  duplex: PrintDuplexMode;
  color: boolean;
  /** A named paper size, or a custom one in microns (portrait) */
  pageSize: 'A3' | 'A4' | 'A5' | 'Legal' | 'Letter' | 'Tabloid' | { width: number; height: number };
  landscape: boolean;
  /** true prints straight to `printer`; false opens the system print dialog with these as defaults */
  silent: boolean;
}

export interface PrintResult {
  success: boolean;
  canceled?: boolean;
  error?: string;
}

export interface UpdateStatus {
  state: 'idle' | 'checking' | 'available' | 'downloading' | 'downloaded' | 'error';
  version?: string;
  releaseDate?: string;
  releaseNotes?: string;
  progress?: number;
  error?: string;
}

declare global {
  interface Window {
    electron?: ElectronAPI;
  }
}
