import { app, BrowserWindow, Menu } from 'electron';
import { initCrashReporting } from './services/crash-reporting';
import { registerProcessCrashLogging } from './services/process-crash-logging';
import { showSplash, type SplashHandle } from './splash-window';
import { startedByWindows } from './services/background/start-rules';
import { appUserModelId } from './services/app-identity';
import { installQuietWindows } from './utils/quiet-windows';

/**
 * Bootstrap. Keep this file's imports light: everything it imports statically
 * is required BEFORE Electron's `ready`, when no window can exist yet. The app
 * proper (app-main.ts: every service, IPC handler and their npm packages, ~1 s
 * of synchronous requires on a warm start) loads once the splash is on screen.
 */

type AppMain = typeof import('./app-main');

// Enable hardware acceleration for better rendering performance
app.commandLine.appendSwitch('enable-gpu-rasterization');
app.commandLine.appendSwitch('enable-zero-copy');
app.commandLine.appendSwitch('ignore-gpu-blocklist');

// App tests on a PC in use: no window in front, no focus taken (development builds only).
installQuietWindows();

// Single-instance lock — second launches focus the existing window instead of spawning a duplicate
// (matters here because a duplicate spawns a second Python sidecar and fights over the workspace).
const gotSingleInstanceLock = app.requestSingleInstanceLock();
if (!gotSingleInstanceLock) {
  // eslint-disable-next-line no-console -- logging engine is not initialized yet
  console.error('[VidTSX] Another instance already holds the single-instance lock (an installed copy of the app also counts) — exiting.');
  app.quit();
  process.exit(0);
}

// Windows taskbar grouping + toast notification identity
if (process.platform === 'win32') {
  app.setAppUserModelId(appUserModelId(app.isPackaged));
}

Menu.setApplicationMenu(null);

// Opt-in crash reporting (Settings > Privacy) to the self-hosted GlitchTip via the
// Sentry SDK, which must initialize before app 'ready'; no-ops without a build-time
// DSN + user consent. GlitchTip can't read native minidumps, so a process that dies
// (renderer, GPU, utility worker) is logged instead and reported like any error.
initCrashReporting();
registerProcessCrashLogging();

let splash: SplashHandle | null = null;
let appMain: AppMain | null = null;
let resolveAppMain: (m: AppMain) => void = () => {};
const appMainLoaded = new Promise<AppMain>((resolve) => {
  resolveAppMain = resolve;
});

/** Run `fn` once the app module is loaded; events that arrive during the splash wait here. */
async function withAppMain(fn: (m: AppMain) => void): Promise<void> {
  fn(await appMainLoaded);
}

app.on('second-instance', (_event, argv) => {
  splash?.focus();
  void withAppMain((m) => m.handleSecondInstance(argv));
});

// macOS hands file-association opens here rather than on argv.
app.on('open-file', (event, filePath) => {
  event.preventDefault();
  void withAppMain((m) => m.handleOpenFile(filePath));
});

async function boot(): Promise<void> {
  await app.whenReady();
  const ready = Date.now();
  // A start by Windows at sign-in shows no splash (it may stay in the tray, T25).
  splash = startedByWindows(process.argv) ? null : await showSplash();
  const splashPainted = Date.now();
  appMain = await import('./app-main');
  resolveAppMain(appMain);
  await appMain.startApp(splash, { ready, splashPainted, appLoaded: Date.now() });
}

void boot();

// Electron does NOT await async 'will-quit' listeners, so the teardown below used
// to race the process exit — harmless most of the time, but fatal when an
// auto-update installer starts copying files over a half-merged SQLite WAL.
// Defer the quit once, await the shared teardown, then exit for real.
// gracefulShutdown() is idempotent and self-limiting (10s cap), so a hung
// subsystem delays the quit briefly instead of wedging it. A quit from the
// splash, before the app module exists, has nothing to tear down.
let quitHandled = false;
app.on('will-quit', (event) => {
  if (quitHandled || !appMain) return;
  quitHandled = true;
  event.preventDefault();
  // Re-quit rather than app.exit(): the second pass falls through this guard and
  // lets Electron run its normal quit sequence, which is what emits 'quit' — the
  // event electron-updater's autoInstallOnAppQuit hook listens for. app.exit()
  // would skip it and silently break install-on-next-quit.
  void appMain.shutdownApp().finally(() => app.quit());
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit();
  }
});

app.on('activate', () => {
  if (BrowserWindow.getAllWindows().length === 0) {
    void withAppMain((m) => m.createMainWindow());
  }
});
