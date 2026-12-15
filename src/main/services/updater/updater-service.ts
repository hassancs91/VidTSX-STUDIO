/**
 * Auto-update engine. Wraps electron-updater in a single serialisable state object
 * that main pushes to the renderer on every transition.
 *
 * Design notes (docs/auto-update-plan.md):
 *  - We never auto-install mid-session. `autoInstallOnAppQuit` applies a staged
 *    update on the next normal quit; the user chooses when to restart.
 *  - `autoDownload` is driven by our own setting, not electron-updater's, so a
 *    manual "Download" click works even when background downloads are off.
 *  - Background checks stay silent on failure; user-triggered ones always answer.
 */

import { app, Notification } from 'electron';
import { autoUpdater, CancellationToken, type UpdateInfo } from 'electron-updater';
import { IPC } from '../../../shared/ipc/channels';
import type {
  UpdateChannel,
  UpdateCheckTrigger,
  UpdaterState,
} from '../../../shared/ipc/types';
import { logEngine } from '../../../logging/log-engine';
import {
  getUpdateAutoDownload,
  getUpdateChannel,
  getUpdateSkippedVersion,
  setUpdateAutoDownload,
  setUpdateChannel,
  setUpdateSkippedVersion,
} from '../settings';
import { getUpdateBlockers } from './update-gate';
import { normalizeReleaseNotes } from './release-notes';
import { configureAutoUpdater } from './updater-config';
import { runInstall } from './update-install';
import { toUserMessage } from './update-error-text';
import { rawErrorMessage } from '../../../shared/errors';
import { sendToMainWindow } from '../main-window';
import { FAKE_UPDATE_VERSION, fakeQuitAndInstall, fakeUpdateReady } from './update-test-seam';

/** Delay after launch before the first check — keeps startup I/O clean. */
const FIRST_CHECK_DELAY_MS = 30_000;
const CHECK_INTERVAL_MS = 6 * 60 * 60 * 1000;
/** While an update sits staged, re-evaluate the busy gate at this cadence. */
const BLOCKER_POLL_MS = 30_000;

let initialized = false;
let downloadToken: CancellationToken | null = null;
let blockerTimer: ReturnType<typeof setInterval> | null = null;
let firstCheckTimer: ReturnType<typeof setTimeout> | null = null;
let pollTimer: ReturnType<typeof setInterval> | null = null;
/** App tests only: a pretend update is ready (update-test-seam.ts). */
let fakeUpdate = false;
const listeners = new Set<(state: UpdaterState) => void>();

let state: UpdaterState = {
  status: 'idle',
  currentVersion: app.getVersion(),
  availableVersion: null,
  releaseNotes: null,
  releaseDate: null,
  progress: null,
  error: null,
  lastCheckedAt: null,
  lastCheckTrigger: 'auto',
  unsupportedReason: null,
  channel: 'stable',
  autoDownload: true,
  installing: false,
  blockers: [],
  skippedVersion: null,
};

export function getUpdaterState(): UpdaterState {
  return state;
}

/** Hear every state change inside main (the tray's update entry, T26). */
export function subscribeUpdaterState(listener: (state: UpdaterState) => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

function push(patch: Partial<UpdaterState>): void {
  state = { ...state, ...patch };
  // Whichever window is the main window now (T143): one made again gets it too.
  sendToMainWindow(IPC.UPDATER_STATE, { state });
  for (const listener of listeners) {
    try {
      listener(state);
    } catch (error) {
      logEngine.warn('Updater', `An updater state listener failed: ${error instanceof Error ? error.message : String(error)}`);
    }
  }
}

function markUnsupported(reason: string): void {
  push({ status: 'unsupported', unsupportedReason: reason });
  logEngine.info('Updater', `Auto-update unavailable: ${reason}`);
}

async function refreshBlockers(): Promise<void> {
  const blockers = await getUpdateBlockers();
  const changed =
    blockers.length !== state.blockers.length ||
    blockers.some((reason, index) => reason !== state.blockers[index]);
  if (changed) push({ blockers });
}

function startBlockerPolling(): void {
  if (blockerTimer) return;
  blockerTimer = setInterval(() => {
    void refreshBlockers();
  }, BLOCKER_POLL_MS);
}

function stopBlockerPolling(): void {
  if (blockerTimer) {
    clearInterval(blockerTimer);
    blockerTimer = null;
  }
}

function wireEvents(): void {
  autoUpdater.on('checking-for-update', () => {
    push({ status: 'checking', error: null, errorDetails: null });
  });

  autoUpdater.on('update-available', (info: UpdateInfo) => {
    push({
      status: 'available',
      availableVersion: info.version,
      releaseNotes: normalizeReleaseNotes(info),
      releaseDate: info.releaseDate ?? null,
      lastCheckedAt: Date.now(),
      error: null,
      errorDetails: null,
    });
    logEngine.info('Updater', `Update available: ${info.version} (current ${state.currentVersion})`);
    void maybeAutoDownload();
  });

  autoUpdater.on('update-not-available', () => {
    push({
      status: 'not-available',
      availableVersion: null,
      progress: null,
      lastCheckedAt: Date.now(),
      error: null,
      errorDetails: null,
    });
  });

  autoUpdater.on('download-progress', (progress) => {
    push({
      status: 'downloading',
      progress: {
        percent: progress.percent ?? 0,
        bytesPerSecond: progress.bytesPerSecond ?? 0,
        transferred: progress.transferred ?? 0,
        total: progress.total ?? 0,
      },
    });
  });

  autoUpdater.on('update-downloaded', (info: UpdateInfo) => {
    downloadToken = null;
    push({
      status: 'downloaded',
      availableVersion: info.version,
      releaseNotes: normalizeReleaseNotes(info),
      progress: null,
      error: null,
      errorDetails: null,
    });
    logEngine.info('Updater', `Update ${info.version} staged — will install on restart or next quit`);
    void refreshBlockers();
    startBlockerPolling();
  });

  autoUpdater.on('error', (error) => {
    const wasDownloading = state.status === 'downloading' || downloadToken !== null;
    downloadToken = null;
    const message = toUserMessage(error);
    // A silent background failure is not the user's problem; a manual check must answer.
    push({
      status: 'error',
      error: message,
      errorDetails: rawErrorMessage(error) || null,
      progress: null,
      lastCheckedAt: Date.now(),
    });
    // Error-level entries become crash-report events for users who opted in. A
    // failed CHECK is routine (offline, GitHub unreachable, rate-limited) and would
    // report twice per launch for every such user — a warning (breadcrumb) is the
    // right weight. A failed DOWNLOAD is rare and worth an event.
    if (wasDownloading) {
      logEngine.error('Updater', 'Update download failed', error);
    } else {
      logEngine.warn('Updater', `Update check failed: ${error instanceof Error ? error.message : String(error)}`);
    }
  });
}

async function maybeAutoDownload(): Promise<void> {
  if (!state.autoDownload) return;
  // A background check must not re-download a version the user explicitly skipped.
  if (state.lastCheckTrigger === 'auto' && state.availableVersion === state.skippedVersion) return;
  await downloadUpdate();
}

export async function checkForUpdates(trigger: UpdateCheckTrigger = 'manual'): Promise<UpdaterState> {
  if (state.status === 'unsupported') return state;
  if (state.status === 'checking' || state.status === 'downloading') return state;
  // An update is already staged. Re-checking would overwrite 'downloaded' with
  // 'available'/'not-available' and silently retract the restart chip.
  if (state.status === 'downloaded' || state.installing) return state;

  push({ lastCheckTrigger: trigger });
  try {
    await autoUpdater.checkForUpdates();
  } catch (error) {
    // The 'error' event already pushed a user-facing message; this catch only
    // stops the rejection from escaping into an unhandled promise.
    logEngine.warn('Updater', `checkForUpdates threw: ${error instanceof Error ? error.message : String(error)}`);
  }
  return state;
}

export async function downloadUpdate(): Promise<{ success: boolean; error?: string }> {
  if (state.status === 'downloading') return { success: true };
  if (state.status === 'downloaded') return { success: true };
  if (!state.availableVersion) return { success: false, error: 'No update is available to download.' };

  try {
    downloadToken = new CancellationToken();
    push({ status: 'downloading', progress: null, error: null, errorDetails: null });
    await autoUpdater.downloadUpdate(downloadToken);
    return { success: true };
  } catch (error) {
    downloadToken = null;
    logEngine.warn('Updater', `downloadUpdate failed: ${error instanceof Error ? error.message : String(error)}`);
    const message = toUserMessage(error);
    push({ status: 'error', error: message, errorDetails: rawErrorMessage(error) || null, progress: null });
    return { success: false, error: message };
  }
}

/**
 * Aborts an in-flight download. Partially transferred bytes stay in the updater
 * cache, so resuming later does not restart from zero.
 */
export function cancelDownload(): boolean {
  if (!downloadToken) return false;
  downloadToken.cancel();
  downloadToken = null;
  push({ status: 'available', progress: null });
  return true;
}

export async function setPrefs(prefs: {
  autoDownload?: boolean;
  channel?: UpdateChannel;
  skipVersion?: string | null;
}): Promise<UpdaterState> {
  if (typeof prefs.autoDownload === 'boolean') {
    await setUpdateAutoDownload(prefs.autoDownload);
    push({ autoDownload: prefs.autoDownload });
  }
  if (prefs.skipVersion !== undefined) {
    await setUpdateSkippedVersion(prefs.skipVersion);
    push({ skippedVersion: prefs.skipVersion });
  }
  if (prefs.channel && prefs.channel !== state.channel) {
    await setUpdateChannel(prefs.channel);
    autoUpdater.allowPrerelease = prefs.channel === 'beta';
    push({ channel: prefs.channel });
    // Switching channels changes what "latest" means — answer immediately rather
    // than leaving the user staring at a stale result for up to six hours.
    if (state.status !== 'unsupported') await checkForUpdates('manual');
  }
  return state;
}

const NOTIFY_HANDOFF_MS = 250;

function showUpdatingNotification(): Promise<void> {
  if (!Notification.isSupported()) return Promise.resolve();
  return new Promise((resolve) => {
    let settled = false;
    const finish = () => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      resolve();
    };
    const timer = setTimeout(finish, NOTIFY_HANDOFF_MS);
    try {
      const toast = new Notification({
        title: 'Updating VidTSX Studio',
        body: 'It opens again by itself when done.',
      });
      toast.once('show', finish);
      toast.once('failed', finish);
      toast.show();
    } catch {
      // A notification failure must never stop the update from starting.
      finish();
    }
  });
}

/**
 * Quits and installs. Awaits full teardown first so the installer can never race
 * SQLite's WAL merge — see services/shutdown.ts. Waits while work is running
 * unless `force` ("Install now", T26).
 */
export async function installUpdate(opts: { force?: boolean } = {}): ReturnType<typeof runInstall> {
  return runInstall(
    {
      status: () => state.status,
      blockers: getUpdateBlockers,
      setBlockers: (blockers) => push({ blockers }),
      setInstalling: (installing) => push({ installing }),
      shutdown: async () => {
        const { gracefulShutdown } = await import('../shutdown');
        await gracefulShutdown();
      },
      notifyInstalling: showUpdatingNotification,
      quitAndInstall: () => (fakeUpdate ? fakeQuitAndInstall() : autoUpdater.quitAndInstall(false, true)),
      toUserMessage,
      log: logEngine.createLogger('Updater'),
    },
    { force: opts.force === true },
  );
}

/** This quit is followed by a start at once: a downloaded update waits for the next one. */
export function keepUpdateForLater(): void {
  autoUpdater.autoInstallOnAppQuit = false;
}

export function initUpdater(): void {
  if (initialized) return;
  initialized = true;

  void (async () => {
    const [autoDownload, channel, skippedVersion] = await Promise.all([
      getUpdateAutoDownload(),
      getUpdateChannel(),
      getUpdateSkippedVersion(),
    ]);
    push({ autoDownload, channel, skippedVersion });

    if (fakeUpdateReady()) {
      fakeUpdate = true;
      push({ status: 'downloaded', availableVersion: FAKE_UPDATE_VERSION, releaseNotes: null, progress: null, error: null });
      logEngine.info('Updater', `App test: pretending update ${FAKE_UPDATE_VERSION} is downloaded`);
      void refreshBlockers();
      startBlockerPolling();
      return;
    }

    // Dev builds have no packaged app to replace. VIDTSX_DEV_UPDATE=1 plus a
    // dev-app-update.yml lets the full flow be exercised from `npm run dev`.
    const devUpdateForced = process.env.VIDTSX_DEV_UPDATE === '1';
    if (!app.isPackaged && !devUpdateForced) {
      markUnsupported('Automatic updates are disabled in development builds.');
      return;
    }

    // Squirrel.Mac refuses unsigned updates, so there is nothing to offer until
    // Developer ID signing + notarization land (docs/auto-update-plan.md §8).
    if (process.platform === 'darwin') {
      markUnsupported('Automatic updates on macOS require a signed build. Download the latest version from GitHub.');
      return;
    }

    // electron-updater's own logger: its "error" lines duplicate what the 'error'
    // event above already classifies, so they stay warnings (breadcrumbs), never
    // crash-report events of their own.
    configureAutoUpdater(autoUpdater, {
      channel,
      devUpdateForced,
      logger: {
        info: (message?: unknown) => logEngine.info('Updater', String(message)),
        warn: (message?: unknown) => logEngine.warn('Updater', String(message)),
        error: (message?: unknown) => logEngine.warn('Updater', String(message)),
      },
    });

    wireEvents();

    firstCheckTimer = setTimeout(() => void checkForUpdates('auto'), FIRST_CHECK_DELAY_MS);
    pollTimer = setInterval(() => void checkForUpdates('auto'), CHECK_INTERVAL_MS);
  })();
}

export function disposeUpdater(): void {
  if (firstCheckTimer) {
    clearTimeout(firstCheckTimer);
    firstCheckTimer = null;
  }
  if (pollTimer) {
    clearInterval(pollTimer);
    pollTimer = null;
  }
  stopBlockerPolling();
}
