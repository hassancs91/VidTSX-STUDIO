import { app, BrowserWindow } from 'electron';
import { readFileSync } from 'fs';
import path from 'path';
import { buildSplashHtml } from './splash-html';

/** Startup never waits longer than this for the splash to paint (a GPU hiccup must not hold the app). */
const SPLASH_PAINT_CAP_MS = 1500;

export interface SplashHandle {
  /** One line under the progress bar ("Preparing your workspace…"). */
  setStatus: (text: string) => void;
  /** Bring the splash forward (a second launch while it is up). */
  focus: () => void;
  /** The main window is on screen: remove the splash without quitting. */
  close: () => void;
  /** Epoch ms the splash went on screen, null if it never did (for the startup log). */
  shownAt: () => number | null;
}

function readIconDataUrl(): string | null {
  const iconPath = app.isPackaged
    ? path.join(process.resourcesPath, 'icon.png')
    : path.join(__dirname, '../../resources/icon.png');
  try {
    return `data:image/png;base64,${readFileSync(iconPath).toString('base64')}`;
  } catch {
    return null;
  }
}

/**
 * The Adobe-style startup splash: a small frameless window created right after
 * Electron's `ready`, before the app module (every service, IPC handler and
 * their npm packages) is loaded. Resolves once the splash has painted while
 * visible: a window's FIRST frame needs main's event loop to reach the screen
 * (shown and then blocked, it stays blank grey), while its CSS progress bar
 * keeps moving through a later blocking load once that frame is up (both
 * screen-captured 2026-10-23). Closing it by hand quits the app.
 */
export async function showSplash(): Promise<SplashHandle> {
  const iconFile = process.platform === 'win32' ? 'icon.ico' : 'icon.png';
  const win = new BrowserWindow({
    width: 520,
    height: 320,
    show: false,
    frame: false,
    resizable: false,
    maximizable: false,
    minimizable: false,
    fullscreenable: false,
    center: true,
    title: 'VidTSX Studio',
    backgroundColor: '#131316',
    icon: app.isPackaged
      ? path.join(process.resourcesPath, iconFile)
      : path.join(__dirname, '../../resources', iconFile),
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });

  let handedOff = false;
  let shownAt: number | null = null;
  win.on('closed', () => {
    if (!handedOff) app.quit();
  });

  const html = buildSplashHtml({ version: app.getVersion(), iconDataUrl: readIconDataUrl() });
  win.loadURL(`data:text/html;base64,${Buffer.from(html).toString('base64')}`).catch(() => {});

  const painted = (async () => {
    try {
      await new Promise<void>((resolve) => win.once('ready-to-show', () => resolve()));
      win.show();
      shownAt = Date.now();
      // Two animation frames after show() = at least one frame composited while visible.
      await win.webContents.executeJavaScript('new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)))');
    } catch {
      // closed before it painted — startup goes on regardless
    }
  })();
  await Promise.race([painted, new Promise((resolve) => setTimeout(resolve, SPLASH_PAINT_CAP_MS))]);

  return {
    setStatus: (text) => {
      if (win.isDestroyed()) return;
      win.webContents.executeJavaScript(`window.__setStatus?.(${JSON.stringify(text)})`).catch(() => {});
    },
    focus: () => {
      if (!win.isDestroyed()) win.focus();
    },
    close: () => {
      handedOff = true;
      if (!win.isDestroyed()) win.destroy();
    },
    shownAt: () => shownAt,
  };
}
