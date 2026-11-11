import { app, BrowserWindow, shell, ipcMain, dialog, nativeTheme } from 'electron';
import { join } from 'path';
import { fileURLToPath } from 'url';
import { dirname } from 'path';
import { writeFile, mkdir, mkdtemp, rm } from 'fs/promises';
import { tmpdir } from 'os';
import { existsSync } from 'fs';
import log from './logger';
import { setupAutoUpdater } from './updater';

// For CommonJS compatibility
const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

// Resolve a suitable icon from the public folder for development and packaged app
const resolveAppIcon = () => {
  const publicDir = join(__dirname, '../../public');
  const candidates = ['icon.png', 'icon.ico', 'icon.icns', "icon.jpeg"];
  for (const name of candidates) {
    const p = join(publicDir, name);
    if (existsSync(p)) return p;
  }
  return undefined;
};

const iconPath = resolveAppIcon();

let mainWindow: BrowserWindow | null = null;

const createWindow = () => {
  // Create the browser window.
  mainWindow = new BrowserWindow({
    width: 1400,
    height: 900,
    minWidth: 800,
    minHeight: 600,
    frame: false, // Remove default titlebar
    javascript: true,
    titleBarStyle: 'hidden', // Hide titlebar on macOS
    title: 'Euclid', // Default window title until the renderer sets document.title
    // Match the OS theme so the pre-paint window isn't a white flash in dark mode
    backgroundColor: nativeTheme.shouldUseDarkColors ? '#171717' : '#ffffff',
    // Set app icon if available (dev or packaged)
    icon: iconPath,
    webPreferences: {
      preload: join(__dirname, '../preload/preload.js'),
      nodeIntegration: false,
      contextIsolation: true,
      webSecurity: true,
    },
    show: false, // Don't show until ready
  });

  // Show window when ready to prevent visual flash
  mainWindow.once('ready-to-show', () => {
    mainWindow?.show();
  });

  // Safety timeout: force-show the window if ready-to-show never fires
  // (e.g. preload/renderer silently fails in packaged app)
  setTimeout(() => {
    if (mainWindow && !mainWindow.isVisible()) {
      mainWindow.show();
    }
  }, 3000);

  // and load the index.html of the app.
  // In development, electron-vite runs a dev server
  // Check if we're in development by looking for the typical dev server
  const isDev = !app.isPackaged;
  
  if (isDev) {
    // electron-vite sets ELECTRON_RENDERER_URL when running `electron-vite dev`.
    // Falling back to the default port keeps plain `electron .` working, while
    // allowing tests (or custom dev servers) to point the window elsewhere.
    const devServerUrl = process.env.ELECTRON_RENDERER_URL || 'http://localhost:5173';
    log.info(`Loading from dev server: ${devServerUrl}`);
    mainWindow.loadURL(devServerUrl);
  } else {
    log.info('Loading from file system');
    mainWindow.loadFile(join(__dirname, '../../dist/index.html'));
  }

  // Open external links in the default browser
  mainWindow.webContents.setWindowOpenHandler((details: { url: string }) => {
    // Web links open in the browser; email and phone links (from text hyperlinks) in their apps
    if (/^(https?|mailto|tel):/i.test(details.url)) {
      shell.openExternal(details.url);
    }
    return { action: 'deny' };
  });

  mainWindow.on('closed', () => {
    mainWindow = null;
  });

  // Intercept OS-native close (X button / Alt+F4) — ask renderer to save,
  // then force-close after a short grace period
  mainWindow.on('close', (event) => {
    if (mainWindow && !mainWindow.isDestroyed()) {
      event.preventDefault();
      mainWindow.webContents.send('prepare-close');
      // Force close after 4s even if renderer doesn't respond
      setTimeout(() => {
        if (mainWindow && !mainWindow.isDestroyed()) {
          mainWindow.destroy();
        }
      }, 4000);
    }
  });

  // Send maximize state changes to renderer
  mainWindow.on('maximize', () => {
    mainWindow?.webContents.send('window-maximized', true);
  });

  mainWindow.on('unmaximize', () => {
    mainWindow?.webContents.send('window-maximized', false);
  });

  // ─── Initialize auto-updater ────────────────────────────
  setupAutoUpdater(mainWindow);
};

// IPC handlers for window controls
ipcMain.on('window-minimize', () => {
  if (mainWindow) {
    mainWindow.minimize();
  }
});

ipcMain.on('window-maximize', () => {
  if (mainWindow) {
    if (mainWindow.isMaximized()) {
      mainWindow.unmaximize();
    } else {
      mainWindow.maximize();
    }
  }
});

ipcMain.on('window-close', () => {
  if (mainWindow && !mainWindow.isDestroyed()) {
    // Use destroy() directly to bypass the 'close' event handler —
    // the renderer has already saved before sending this IPC.
    mainWindow.destroy();
  }
});

// Renderer has finished saving and confirms it's ready to close
ipcMain.on('confirm-close', () => {
  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.destroy();
  }
});

ipcMain.on('window-fullscreen', () => {
  if (mainWindow) {
    mainWindow.setFullScreen(!mainWindow.isFullScreen());
  }
});

ipcMain.on('window-devtools', () => {
  if (mainWindow) {
    if (mainWindow.webContents.isDevToolsOpened()) {
      mainWindow.webContents.closeDevTools();
    } else {
      mainWindow.webContents.openDevTools();
    }
  }
});

// File system handlers for autosave
ipcMain.handle('save-json-file', async (_event, { fileName, content }) => {
  try {
    // Get user's documents directory
    const userDataPath = app.getPath('userData');
    const autosavePath = join(userDataPath, 'autosaves');
    
    // Ensure autosaves directory exists
    await mkdir(autosavePath, { recursive: true });
    
    const filePath = join(autosavePath, fileName);
    await writeFile(filePath, content, 'utf-8');
    
    return { success: true, path: filePath };
  } catch (error) {
    log.error('Error saving JSON file:', error);
    return { success: false, error: String(error) };
  }
});

ipcMain.handle('save-json-file-dialog', async (_event, { defaultName, content }) => {
  try {
    const result = await dialog.showSaveDialog({
      title: 'Save Project',
      defaultPath: defaultName,
      filters: [
        { name: 'JSON Files', extensions: ['json'] },
        { name: 'All Files', extensions: ['*'] }
      ]
    });
    
    if (result.canceled || !result.filePath) {
      return { success: false, canceled: true };
    }
    
    await writeFile(result.filePath, content, 'utf-8');
    return { success: true, path: result.filePath };
  } catch (error) {
    log.error('Error saving JSON file via dialog:', error);
    return { success: false, error: String(error) };
  }
});

// ─── PPTX Import/Export IPC Handlers ─────────────────────────

ipcMain.handle('open-pptx-dialog', async () => {
  try {
    const result = await dialog.showOpenDialog({
      title: 'Import PowerPoint File',
      filters: [
        { name: 'PowerPoint Presentations', extensions: ['pptx'] },
        { name: 'All Files', extensions: ['*'] }
      ],
      properties: ['openFile']
    });
    
    if (result.canceled || !result.filePaths || result.filePaths.length === 0) {
      return { success: false, canceled: true };
    }
    
    const filePath = result.filePaths[0];
    const { readFile } = await import('fs/promises');
    const buffer = await readFile(filePath);
    
    // Return as base64 for transfer to renderer
    const base64 = buffer.toString('base64');
    const fileName = filePath.split(/[/\\]/).pop() || 'presentation.pptx';
    
    return { success: true, data: base64, name: fileName, path: filePath };
  } catch (error) {
    log.error('Error opening PPTX file:', error);
    return { success: false, error: String(error) };
  }
});

ipcMain.handle('save-pptx-dialog', async (_event, { defaultName, base64Data }) => {
  try {
    const result = await dialog.showSaveDialog({
      title: 'Save PowerPoint Presentation',
      defaultPath: defaultName || 'euclid-export.pptx',
      filters: [
        { name: 'PowerPoint Presentations', extensions: ['pptx'] },
        { name: 'All Files', extensions: ['*'] }
      ]
    });
    
    if (result.canceled || !result.filePath) {
      return { success: false, canceled: true };
    }
    
    const buffer = Buffer.from(base64Data, 'base64');
    await writeFile(result.filePath, buffer);
    
    return { success: true, path: result.filePath };
  } catch (error) {
    log.error('Error saving PPTX file:', error);
    return { success: false, error: String(error) };
  }
});

// ─── Printing ────────────────────────────────────────────────

const PRINT_PAGE_SIZES = ['A3', 'A4', 'A5', 'Legal', 'Letter', 'Tabloid'] as const;
const PRINT_DUPLEX_MODES = ['simplex', 'longEdge', 'shortEdge'] as const;

ipcMain.handle('print:get-printers', async () => {
  if (!mainWindow || mainWindow.isDestroyed()) return [];
  try {
    const printers = await mainWindow.webContents.getPrintersAsync();
    return printers.map((printer) => ({
      name: printer.name,
      displayName: printer.displayName || printer.name,
      isDefault: !!printer.isDefault,
    }));
  } catch (error) {
    log.error('Error listing printers:', error);
    return [];
  }
});

/**
 * Prints a document the renderer laid out. It is written to a temp folder with
 * its page images and loaded into a hidden window, so the printer gets the
 * pages at full resolution rather than a capture of the editor.
 */
ipcMain.handle('print:document', async (_event, { html, images, settings }) => {
  if (typeof html !== 'string' || !Array.isArray(images) || !settings || typeof settings !== 'object') {
    return { success: false, error: 'Invalid print request' };
  }

  const dir = await mkdtemp(join(tmpdir(), 'euclid-print-'));
  let printWindow: BrowserWindow | null = null;
  try {
    // The HTML names its images page-1.png, page-2.png, … in this order
    await Promise.all(images.map((data, i) => writeFile(join(dir, `page-${i + 1}.png`), Buffer.from(data))));
    await writeFile(join(dir, 'index.html'), html, 'utf8');

    // Only static markup and images are loaded here; nothing in it needs to run
    printWindow = new BrowserWindow({
      show: false,
      webPreferences: { javascript: false, nodeIntegration: false, contextIsolation: true, sandbox: true },
    });
    // Resolves after the load event, so every page image is decoded
    await printWindow.loadFile(join(dir, 'index.html'));

    const pageSize: Electron.WebContentsPrintOptions['pageSize'] = typeof settings.pageSize === 'string'
      ? PRINT_PAGE_SIZES.find((size) => size === settings.pageSize) ?? 'A4'
      : {
          width: Math.max(353, Math.round(Number(settings.pageSize?.width)) || 210000),
          height: Math.max(353, Math.round(Number(settings.pageSize?.height)) || 297000),
        };

    const target = printWindow;
    return await new Promise((resolve) => {
      target.webContents.print({
        silent: settings.silent !== false,
        printBackground: true,
        deviceName: typeof settings.printer === 'string' && settings.printer ? settings.printer : undefined,
        color: settings.color !== false,
        // The document already places every sheet; the printer must not add its own margins
        margins: { marginType: 'none' },
        landscape: !!settings.landscape,
        copies: Math.min(999, Math.max(1, Math.round(Number(settings.copies)) || 1)),
        collate: settings.collate !== false,
        duplexMode: PRINT_DUPLEX_MODES.find((mode) => mode === settings.duplex) ?? 'simplex',
        pageSize,
      }, (success, failureReason) => {
        resolve(success
          ? { success: true }
          : { success: false, canceled: failureReason === 'cancelled', error: failureReason });
      });
    });
  } catch (error) {
    log.error('Error printing document:', error);
    return { success: false, error: String(error) };
  } finally {
    if (printWindow && !printWindow.isDestroyed()) printWindow.destroy();
    await rm(dir, { recursive: true, force: true }).catch(() => undefined);
  }
});

// ─── Renderer Log Forwarding ─────────────────────────────────

// IPC handler to receive log messages from the renderer process
ipcMain.on('log-message', (_event, { level, message, ...meta }) => {
  switch (level) {
    case 'error':
      log.error(`[Renderer] ${message}`, meta);
      break;
    case 'warn':
      log.warn(`[Renderer] ${message}`, meta);
      break;
    case 'info':
      log.info(`[Renderer] ${message}`, meta);
      break;
    case 'debug':
    default:
      log.debug(`[Renderer] ${message}`, meta);
      break;
  }
});

// ─── Global Exception Handlers ───────────────────────────────

// Catch unhandled exceptions and promise rejections and log them
process.on('uncaughtException', (error) => {
  log.error('Uncaught Exception:', error);
});

process.on('unhandledRejection', (reason) => {
  log.error('Unhandled Promise Rejection:', reason);
});

// This method will be called when Electron has finished
// initialization and is ready to create browser windows.
// Some APIs can only be used after this event occurs.
app.on('ready', createWindow);

// Quit when all windows are closed, except on macOS. There, it's common
// for applications and their menu bar to stay active until the user quits
// explicitly with Cmd + Q.
app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit();
  }
});

app.on('activate', () => {
  // On OS X it's common to re-create a window in the app when the
  // dock icon is clicked and there are no other windows open.
  if (BrowserWindow.getAllWindows().length === 0) {
    createWindow();
  }
});

// In this file you can include the rest of your app's specific main process
// code. You can also put them in separate files and import them here.
