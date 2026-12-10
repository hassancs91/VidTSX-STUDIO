// The one place that knows which window is "the main window" right now (T143).
// The window can be made again after its page closed it (T141), so services
// that push to it (the resource meter, the updater, the tray) ask here every
// time instead of keeping the first window they were given.

import type { BrowserWindow } from 'electron';
import { logEngine } from '../../logging/log-engine';

const log = logEngine.createLogger('MainWindow');

type WindowListener = (win: BrowserWindow | null) => void;

let current: BrowserWindow | null = null;
const listeners = new Set<WindowListener>();

function notify(win: BrowserWindow | null): void {
  for (const listener of listeners) {
    try {
      listener(win);
    } catch (err) {
      log.warn('A main-window listener failed', { error: err instanceof Error ? err.message : String(err) });
    }
  }
}

/** A new main window was made: it becomes the current one until it closes. */
export function setMainWindow(win: BrowserWindow): void {
  current = win;
  win.once('closed', () => {
    if (current !== win) return;
    current = null;
    notify(null);
  });
  notify(win);
}

/** The current main window, or null when there is none (closed, destroyed, not made yet). */
export function getMainWindow(): BrowserWindow | null {
  if (current && current.isDestroyed()) current = null;
  return current;
}

/** Hear when the main window changes (a new one is made, or the current one closes). */
export function onMainWindowChange(listener: WindowListener): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** Push to the current main window's page. False when there is no window to
 *  reach (or it went away during the send); never throws. */
export function sendToMainWindow(channel: string, payload: unknown): boolean {
  const win = getMainWindow();
  if (!win) return false;
  try {
    if (win.webContents.isDestroyed()) return false;
    win.webContents.send(channel, payload);
    return true;
  } catch (err) {
    // Destroyed between the check and the send: the push is dropped, not fatal.
    log.warn('A push to the main window was dropped', { channel, error: err instanceof Error ? err.message : String(err) });
    return false;
  }
}

/** Tests only: forget the window and the listeners. */
export function resetMainWindowForTests(): void {
  current = null;
  listeners.clear();
}
