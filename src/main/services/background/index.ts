// The app running without its window (release-1.6 step 4, T24/T25): the tray
// icon, the close-to-tray decision, the once-only notice, start with Windows,
// and Settings > Background. app-main wires the main window in with initBackground().

import { app, Notification, type BrowserWindow } from 'electron';
import { logEngine } from '../../../logging/log-engine';
import type { BackgroundSettings } from '../../../shared/ipc/types';
import { checkBackgroundSettings, readBackgroundSettings, trayNoticeFlag, writeBackgroundSettings } from './background-settings';
import { applyBackgroundChange } from './apply-change';
import { applyLoginItem } from './login-item';
import { electronLoginItem } from './electron-login-item';
import { startedByWindows, startsHidden } from './start-rules';
import { decideClose, type CloseDecision } from './close-decision';
import { createTrayNotice } from './tray-notice';
import { createTrayController, type QueueSnapshot, type TrayController } from './tray-controller';
import { makeElectronTray } from './electron-tray';
import type { TrayAction } from './tray-menu-model';

const log = logEngine.createLogger('Background');

type RenderQueueModule = typeof import('../render-queue');

interface WindowAccess {
  getWindow(): BrowserWindow | null;
  createWindow(): BrowserWindow;
}

let windows: WindowAccess | null = null;
let queueModule: RenderQueueModule | null = null;
let controller: TrayController | null = null;
let quitting = false;
let noticesShown = 0;
/** This run was started by Windows with Start minimized on: no window until asked for. */
let hiddenStart = false;

function snapshot(queue: RenderQueueModule): QueueSnapshot {
  const q = queue.getRenderQueue();
  return { jobs: q.list(), paused: q.paused };
}

/** Bring the main window back (tray Open, a second launch, the notice). */
export function showMainWindow(): void {
  if (!windows) return;
  const existing = windows.getWindow();
  hiddenStart = false;
  const win = existing && !existing.isDestroyed() ? existing : windows.createWindow();
  if (win.isMinimized()) win.restore();
  if (!win.isVisible()) win.show();
  win.focus();
}

function runAction(action: TrayAction): void {
  if (action === 'open') return showMainWindow();
  if (action === 'quit') {
    log.info('Quit chosen from the tray');
    quitting = true;
    app.quit();
    return;
  }
  const result = queueModule?.getRenderQueue().setPaused(action === 'pause');
  if (result && !result.success) log.error('The tray could not pause or resume the queue', undefined, { error: result.error });
}

function trayController(queue: RenderQueueModule): TrayController {
  if (controller) return controller;
  controller = createTrayController({
    makeTray: (onOpen) => {
      // App tests only: prove a tray that cannot be made leaves closing as quitting.
      if (!app.isPackaged && process.env.VIDTSX_E2E_TRAY === 'fail') throw new Error('Tray made to fail for an app test');
      return makeElectronTray(onOpen);
    },
    readQueue: () => snapshot(queue),
    subscribeQueue: (onChanged) =>
      queue.subscribeRenderQueue({ changed: (jobs, state) => onChanged({ jobs, paused: state?.paused ?? false }) }),
    run: runAction,
    log,
  });
  return controller;
}

/** The tray icon exists while "Keep running in the tray" is on, and while a
 *  start minimized by Windows has not shown its window yet. */
async function syncTray(settings: BackgroundSettings): Promise<void> {
  const win = windows?.getWindow();
  const stillHidden = hiddenStart && !(win && !win.isDestroyed() && win.isVisible());
  if (!settings.closeToTray && !stillHidden) {
    controller?.destroy();
    return;
  }
  queueModule ??= await import('../render-queue');
  trayController(queueModule).ensure();
}

/** What closing the main window does right now. */
export function closeDecision(): CloseDecision {
  let closeToTray = false;
  try {
    closeToTray = readBackgroundSettings().closeToTray;
  } catch (err) {
    // Settings unreadable: the safe path is the old behaviour (closing quits).
    log.error('Could not read the background settings; closing the window quits', err);
  }
  return decideClose({ closeToTray, quitting, trayReady: controller?.isReady() ?? false });
}

const showTrayNoticeOnce = createTrayNotice({
  flag: trayNoticeFlag,
  notify: () => {
    if (!Notification.isSupported()) return false;
    const notice = new Notification({
      title: 'VidTSX Studio is still running',
      body: 'Renders carry on in the background. Open or quit the app from its icon in the tray, by the clock.',
    });
    notice.on('click', showMainWindow);
    notice.show();
    noticesShown += 1;
    return true;
  },
  log,
});

/** Close becomes hide while the tray is on (installed before the quit-flush guard). */
export function installCloseToTray(win: BrowserWindow): void {
  // Windows signing out or shutting down: never hide, let the window close.
  win.on('query-session-end', () => {
    quitting = true;
  });
  win.on('close', (event) => {
    if (closeDecision() !== 'hide') return;
    event.preventDefault();
    win.hide();
    log.info('Window closed to the tray');
    showTrayNoticeOnce();
  });
}

export function isQuitting(): boolean {
  return quitting;
}

export function getBackgroundSettings(): BackgroundSettings {
  return readBackgroundSettings();
}

/** Only the installed app registers with Windows; a development copy saves the settings and says so. */
export function canStartWithWindows(): boolean {
  return app.isPackaged;
}

/** Save a change (refused in plain words when not allowed), register or remove the
 *  start-up entry, then add or remove the tray icon. */
export async function setBackgroundSettings(change: unknown): Promise<{ success: boolean; error?: string; settings?: BackgroundSettings }> {
  const result = applyBackgroundChange(change, {
    current: readBackgroundSettings,
    check: checkBackgroundSettings,
    write: writeBackgroundSettings,
    loginItem: (on) => applyLoginItem(electronLoginItem, on, canStartWithWindows(), process.execPath),
    log,
  });
  if (result.success) await syncTray(result.settings);
  return result;
}

/** Called before the main window is made: true when this start stays in the tray (T25). */
export function prepareStart(): boolean {
  try {
    const settings = readBackgroundSettings();
    hiddenStart = startsHidden(settings, startedByWindows(process.argv));
    // Keep the entry pointing at this copy (an update can move it); never adds one that is off.
    if (settings.startWithWindows && canStartWithWindows()) {
      const result = applyLoginItem(electronLoginItem, true, true, process.execPath);
      if (!result.ok) log.error('Could not refresh the start-with-Windows entry', undefined, { reason: result.error });
    }
  } catch (err) {
    log.error('Could not read the background settings at startup; the window opens', err);
    hiddenStart = false;
  }
  if (hiddenStart) log.info('Started by Windows: staying in the tray');
  return hiddenStart;
}

/** Whether the main window shows when it is ready: always, unless this start stays in the tray and the tray icon exists. */
export function showWindowAtStart(): boolean {
  return !(hiddenStart && (controller?.isReady() ?? false));
}

/** At startup: remember the window, mark quits, and show the tray when it is on. */
export async function initBackground(access: WindowAccess): Promise<void> {
  windows = access;
  app.on('before-quit', () => {
    quitting = true;
  });
  app.on('will-quit', () => controller?.destroy());
  // App tests only (an unpackaged build with this variable set): the tray's
  // menu and notices, which no test can click on the real taskbar.
  if (!app.isPackaged && process.env.VIDTSX_E2E_TRAY === '1') {
    (globalThis as Record<string, unknown>).__vidtsxTray = {
      model: () => controller?.model() ?? null,
      act: (action: TrayAction) => controller?.act(action),
      notices: () => noticesShown,
    };
  }
  try {
    await syncTray(readBackgroundSettings());
  } catch (err) {
    log.error('Could not set up the tray at startup', err);
  }
}
