import { app, BrowserWindow } from 'electron';
import path from 'path';
import { registerAllIPC } from './ipc/register';
import { installQuitFlushGuard } from './ipc/flush-guard';
import { ensureProjectsDir } from './utils/paths';
import { initLLMEngine } from './services/llm-init';
import { initImageEngine } from './services/image-init';
import { initVideoEngine } from './services/video-init';
import { initSttEngine } from './services/stt/stt-init';
import { initExportEngines, sweepExportScratch } from './services/studio/export-engines';
import { initSdImageCategory } from './services/sdimage-init';
import { initSdVideoCategory } from './services/sdvideo-init';
import { initAiRuntime } from './services/ai-runtime';
import { registerThreedCategory } from './services/python-models/threed-category';
import { initLogging } from './services/log-init';
import { migrateImageStudio } from './services/image-studio-migrate';
import { migrateVideoStudio } from './services/video-studio-migrate';
import { migrateTranscriptionProjects } from './services/transcription-projects-migrate';
import { migrateRenderQueueAtStartup } from './services/render-queue-migrate';
import { migrateSettings, migrateProviderSettings } from './services/settings-migrate';
import { migrateSensitiveSettings } from './services/settings-db';
import { migrateAiUsage } from './services/ai-usage-migrate';
import { migrateFlowsProjects } from './services/flows-projects-migrate';
import { migrateDownloads } from './services/download-manager/download-state-migrate';
import { initSystemMonitor } from './services/system-monitor';
import { initDownloadEngine, restoreDownloads } from './services/download-manager';
import { registerSourceRunIdentity } from './services/app-identity';
import { initUpdater } from './services/updater/updater-service';
import { getMainWindow, sendToMainWindow, setMainWindow } from './services/main-window';
import { gracefulShutdown } from './services/shutdown';
import { closeDecision, closeHeldByQuitQuestion, initBackground, installCloseToTray, installQuitQuestion, prepareStart, showWindowAtStart, showWindowForUserStart } from './services/background';
import {
  hasPendingPackage,
  packageFromArgv,
  packageKindFor,
  setPendingPackage,
  type PendingPackage,
} from './services/packages/pending-open';
import { IPC } from '../shared/ipc/channels';
import { logEngine } from '../logging/log-engine';
import type { SplashHandle } from './splash-window';

/**
 * The app proper, loaded by the bootstrap (index.ts) once the splash is on
 * screen. A separate rollup ENTRY (electron.vite.config.mjs), not a lazy
 * chunk: it lands in out/main/ beside index.js, so every `__dirname` path
 * below and in the services it pulls in resolves exactly as before the split.
 */

/** Epoch-ms marks the bootstrap takes before this module exists (for the startup log). */
export interface BootMarks {
  ready: number;
  splashPainted: number;
  appLoaded: number;
}

/** startApp has made the main window once (T119). */
let mainWindowMade = false;
let splash: SplashHandle | null = null;

/** Milliseconds since the OS created this process (Electron's own clock), or null. */
function sinceLaunch(at: number): number | null {
  const created = process.getCreationTime();
  return created === null ? null : Math.round(at - created);
}

/** Park a double-clicked package and tell the window which screen to go to.
 *  The path waits in main until that screen claims it, so a cold start into
 *  another screen cannot drop it. */
function queuePackageOpen(pkg: PendingPackage): void {
  setPendingPackage(pkg);
  const channel =
    pkg.kind === 'agent' ? IPC.AGENTS_PACKAGE_OPEN_FILE
    : pkg.kind === 'flow' ? IPC.FLOWS_PACKAGE_OPEN_FILE
    : pkg.kind === 'pack' ? IPC.STUDIO_PACK_PACKAGE_OPEN_FILE
    : pkg.kind === 'template' ? IPC.TEMPLATES_PACKAGE_OPEN_FILE
    : IPC.STUDIO_PACKAGE_OPEN_FILE;
  // No window yet: the screen claims the parked package when it mounts.
  sendToMainWindow(channel, { filePath: pkg.filePath });
}

/** A second launch: hand over its package (if any) and bring the window forward. */
export function handleSecondInstance(argv: string[]): void {
  const pkg = packageFromArgv(argv);
  if (pkg) queuePackageOpen(pkg);
  // The window may be hidden in the tray (T24) or gone (T141): bring it back.
  // Before startApp has made it (a start by Windows still loading, T119) it
  // shows once ready.
  showWindowForUserStart(mainWindowMade);
}

/** macOS hands file-association opens here rather than on argv. */
export function handleOpenFile(filePath: string): void {
  const kind = packageKindFor(filePath);
  if (kind) queuePackageOpen({ kind, filePath });
}

export function createMainWindow(): BrowserWindow {
  const isMac = process.platform === 'darwin';

  const iconFile = process.platform === 'win32' ? 'icon.ico' : 'icon.png';
  const iconPath = app.isPackaged
    ? path.join(process.resourcesPath, iconFile)
    : path.join(__dirname, '../../resources', iconFile);

  const win = new BrowserWindow({
    show: false,
    width: 1200,
    height: 800,
    // Below this the screens are cut off (T103); every screen fits at 800x600.
    minWidth: 800,
    minHeight: 600,
    backgroundColor: '#1a1a1e',
    icon: iconPath,
    ...(isMac && {
      titleBarStyle: 'hidden',
      trafficLightPosition: { x: 12, y: 10 },
    }),
    webPreferences: {
      preload: path.join(__dirname, '../preload/preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      webSecurity: app.isPackaged, // Enabled in production; disabled in dev for localhost module server
      webviewTag: true, // Required for YouTube Thumbnail Tester live preview
    },
  });

  win.webContents.on('before-input-event', (_event, input) => {
    if (input.control && input.shift && input.key.toLowerCase() === 'i' && !app.isPackaged) {
      win.webContents.toggleDevTools();
    }
  });

  win.once('ready-to-show', () => {
    // A start by Windows with Start minimized on stays in the tray (T25).
    if (showWindowAtStart()) win.show();
    // Show first, then drop the splash, so the desktop never flashes between them.
    if (splash) {
      splash.close();
      splash = null;
      logEngine.info('Startup', `Main window shown ${sinceLaunch(Date.now())}ms after launch`);
    }
    // A cold-start double-click: the target screen also claims on mount, so
    // this is purely the nudge that gets the user there.
    if (hasPendingPackage('project')) {
      win.webContents.send(IPC.STUDIO_PACKAGE_OPEN_FILE, {});
    }
    if (hasPendingPackage('agent')) {
      win.webContents.send(IPC.AGENTS_PACKAGE_OPEN_FILE, {});
    }
    if (hasPendingPackage('flow')) {
      win.webContents.send(IPC.FLOWS_PACKAGE_OPEN_FILE, {});
    }
    if (hasPendingPackage('pack')) {
      win.webContents.send(IPC.STUDIO_PACK_PACKAGE_OPEN_FILE, {});
    }
    if (hasPendingPackage('template')) {
      win.webContents.send(IPC.TEMPLATES_PACKAGE_OPEN_FILE, {});
    }
  });

  // Q10 quit-flush: defer the first close while the Studio editor flushes its
  // debounced autosave (the renderer acks instantly when nothing is dirty).
  // Close to the tray (T24) hides instead; the flush then waits for the real close.
  // With renders running the close asks first (T26); a held close flushes nothing.
  installCloseToTray(win);
  installQuitQuestion(win);
  installQuitFlushGuard(win, () => closeDecision() === 'hide' || closeHeldByQuitQuestion());

  if (process.env.ELECTRON_RENDERER_URL) {
    win.loadURL(process.env.ELECTRON_RENDERER_URL);
  } else {
    win.loadFile(path.join(__dirname, '../renderer/index.html'));
  }

  // The one owner of "the main window" (T143): the monitor, the updater and
  // the tray follow this window, and one made again later.
  setMainWindow(win);
  mainWindowMade = true;
  return win;
}

/** Teardown for the bootstrap's will-quit (DB flushes, paused downloads, …). */
export async function shutdownApp(): Promise<void> {
  await gracefulShutdown();
}

/**
 * Everything that used to run in `app.whenReady()`: migrations, engine
 * registration, IPC, then the main window, which replaces the splash when it
 * first paints.
 */
export async function startApp(splashHandle: SplashHandle | null, boot: BootMarks): Promise<void> {
  const startupBegan = Date.now();
  splash = splashHandle;
  splash?.setStatus('Preparing your workspace…');

  // A .vidtsx, .vidtsxagent, .vidtsxflow, .vidtsxpack, .vidtsxtransition or .vidtsxfilter passed
  // on the command line (Windows/Linux file association).
  const launchPackage = packageFromArgv(process.argv);
  if (launchPackage) setPendingPackage(launchPackage);

  // Initialize log engine (file logging) — everything else can log
  await initLogging();

  // Ensure projects directory exists
  await ensureProjectsDir();

  // Migrate the Image Studio JSON manifest into SQLite + reconcile orphan image
  // files on disk that never made it into the manifest (see image-studio-migrate.ts).
  await migrateImageStudio();

  // Initialize Video Studio DB + reconcile orphan video files on disk.
  await migrateVideoStudio();

  // Migrate legacy per-project JSON files under transcription-projects/ into SQLite.
  await migrateTranscriptionProjects();

  // Migrate legacy render-queue.json + render-history.json into SQLite. A
  // damaged queue database is logged and never stops the app opening (T95).
  await migrateRenderQueueAtStartup();

  // Initialize flows projects DB (node-graph builder).
  await migrateFlowsProjects();

  // Settings must migrate before any engine init — llm/image/audio/sdimage/localllm
  // engines all read provider configs + active model selections from settings.
  await migrateSettings();

  // BYOK migration: seed shared provider credentials from legacy per-engine
  // configs and drop removed VidTSX provider rows. Must run before engine init.
  await migrateProviderSettings();

  // Encrypt plaintext provider keys at rest (safeStorage / Q4). After the
  // migrations above so it re-encrypts their final shape; before engine init
  // is irrelevant — reads handle both forms transparently.
  migrateSensitiveSettings();

  // A library folder change ends here, before anything reads the library
  // (LIBRARY_FOLDER_DESIGN.md section 4). Never throws.
  const { finishLibrarySwitchAtStartup } = await import('./services/library/library-folder-app');
  await finishLibrarySwitchAtStartup();

  splash?.setStatus('Starting engines…');

  // Initialize LLM engine with saved provider configs
  await initLLMEngine();

  // Initialize image generation engine with saved provider configs
  await initImageEngine();

  // Initialize cloud video generation engine (fal) from the shared credentials
  await initVideoEngine();

  // Initialize transcription engine (local whisper / AssemblyAI / OpenRouter)
  await initSttEngine();

  // Studio export engines (docs/export-engines-plan.md) — the Remotion path
  // is always registered; nothing here touches disk or spawns a process.
  initExportEngines();
  // Scratch folders and Remotion asset copies a crash or a kill left behind
  // (Stage 4) — disk only, off the startup path.
  void sweepExportScratch().catch(() => {});
  // Library index v2 (E1): back up a pre-E1 index once, back-fill `kind`,
  // then probe durations in the background. Never blocks startup.
  void import('./services/library/library-migrate')
    .then(({ migrateLibraryIndexAtStartup }) => migrateLibraryIndexAtStartup())
    .catch(() => {});
  // Webpack bundle folders unused for 7 days (bundle-cache-prune.ts), except any
  // a saved render-queue job still points at. Disk only, off the startup path;
  // when the queue cannot be read, nothing is pruned.
  void import('./services/render-queue-db')
    .then(({ peekQueueJobs }) => peekQueueJobs().flatMap((job) => (job.bundleUrl ? [job.bundleUrl] : [])))
    .then(async (keep) => (await import('./services/remotion-bundler')).pruneStaleBundles(keep))
    .catch(() => {});

  // Local AI engines (sherpa-onnx audio, sd-cli image/video, node-llama-cpp)
  // are NOT initialized here — no native addons, GPU probes, or model-folder
  // scans at startup (internal/old-plans/V1_RELEASE_PLAN.md Phase B). Each engine lazy-inits via
  // its ensure* function on the first IPC call that needs it. Only the
  // model-library categories register now so on-demand scans work.
  await initSdImageCategory();
  await initSdVideoCategory();
  // AI runtime (downloadable Python + PyTorch): registry entry + staging cleanup, no Python spawned.
  await initAiRuntime();
  registerThreedCategory();

  // Migrate legacy downloads.json into SQLite before the download engine reads state.
  await migrateDownloads();

  // Initialize download manager engine
  initDownloadEngine({ maxConcurrent: 3 });
  await restoreDownloads();

  // Migrate legacy ai-usage-log.json into SQLite before the service opens the DB.
  await migrateAiUsage();

  // Initialize AI usage tracking service
  const { aiUsageService } = await import('./services/ai-usage');
  await aiUsageService.init();

  registerAllIPC();

  // Re-queue TSX generation jobs that were still queued at last quit — held,
  // not running, so no LLM work (or claude.exe spawn) happens without the user.
  // After registerAllIPC so the job-event broadcast listener is attached.
  const { tsxJobEngine } = await import('./services/tsx-jobs/tsx-job-engine');
  const { getTsxJobsMaxConcurrent } = await import('./services/settings');
  tsxJobEngine.configure({ maxConcurrent: await getTsxJobsMaxConcurrent() });
  await tsxJobEngine.restore();

  // TSX builder dev entry (docs/studio/TSX_BUILDER_DESIGN.md §5): dev builds, plus a
  // packaged PROBE build (`electron-vite build --mode probe`, P2 part 5: the free
  // probes through a packaged app; a release build's MODE is 'production'), and
  // only when VIDTSX_TSX_BUILDER_SPIKE names a request file. Runs detached.
  // After restore(): its `build` mode starts a job on the engine.
  if ((!app.isPackaged || import.meta.env.MODE === 'probe') && process.env.VIDTSX_TSX_BUILDER_SPIKE) {
    void import('./services/tsx-builder/builder-spike').then((m) => m.runBuilderSpikeFromEnv());
  }

  splash?.setStatus('Opening VidTSX Studio…');
  // Close to the tray (T24) and start with Windows (T25): decide whether this
  // start stays in the tray, and make the tray icon, before the window exists.
  prepareStart();
  await initBackground({ getWindow: getMainWindow, createWindow: createMainWindow });
  createMainWindow();

  app.setAboutPanelOptions({
    applicationName: 'VidTSX Studio',
    applicationVersion: app.getVersion(),
    copyright: 'Copyright (C) 2026 LearnWithHasan',
    iconPath: path.join(process.resourcesPath, 'icon.ico'),
  });

  // Start system resource monitor (always-on, sends push events every 2s)
  initSystemMonitor();

  // Notifications of a copy run from source say "VidTSX Studio", not "Electron".
  void registerSourceRunIdentity({
    isPackaged: app.isPackaged,
    platform: process.platform,
    iconPath: path.join(__dirname, '../../resources/icon.png'),
  }).catch((err: unknown) => logEngine.error('AppIdentity', 'Could not register the notification name and icon', err));

  // Auto-update: first check is delayed 30s so it never competes with startup.
  initUpdater();

  // The render queue lives in main (release-1.6 step 1): recover what the last
  // run left and start waiting jobs, a few seconds in so the first render
  // never competes with the window's first paint.
  setTimeout(() => {
    void import('./services/render-queue')
      .then(({ startRenderQueue, getRenderQueue }) => {
        startRenderQueue();
        // Sweep expired prepared Studio export entries once the queue is loaded,
        // keeping everything a queued, running or retryable job still names.
        const jobs = getRenderQueue().list();
        void Promise.all([
          import('./utils/paths'),
          import('./services/studio/export-entry-prune'),
        ])
          .then(([{ getStudioExportEntriesDir }, { protectedStudioExportPaths, pruneStudioExportEntries }]) =>
            pruneStudioExportEntries(getStudioExportEntriesDir(), {
              keepPaths: protectedStudioExportPaths(jobs),
            }),
          )
          .catch(() => {});
      })
      // Commands waiting for the user's yes: ask, and time out after 24 h (T37).
      .then(() => import('./services/own-command/approvals-app'))
      .then(({ startApprovalWatch }) => startApprovalWatch())
      .catch((err) => logEngine.error('RenderQueue', 'Could not start the render queue', err));
  }, 3000);

  // Remotion's render browser (130 MB download), fetched now in the background so the
  // first render never stalls on it (render-browser-warmup.ts). Never throws.
  void import('./services/render-browser-warmup')
    .then(({ warmRenderBrowserAtLaunch }) => warmRenderBrowserAtLaunch())
    .catch((err) => logEngine.error('RenderBrowser', 'Could not start the render browser download', err));

  // The door (T28): open it if the user left it on in Settings > Outside access.
  void import('./services/door')
    .then(({ startDoorAtLaunch }) => startDoorAtLaunch())
    .catch((err) => logEngine.error('Door', 'Could not open the door', err));

  const splashShownAt = splashHandle?.shownAt() ?? null;
  logEngine.info(
    'Startup',
    `Main-process init complete in ${Date.now() - startupBegan}ms (app module → window created); ` +
      `ready ${sinceLaunch(boot.ready)}ms after launch, ` +
      `splash shown ${splashShownAt === null ? 'never' : `${sinceLaunch(splashShownAt)}ms after launch`}, ` +
      `painted +${boot.splashPainted - boot.ready}ms after ready, app module loaded in ${boot.appLoaded - boot.splashPainted}ms`,
  );
}
