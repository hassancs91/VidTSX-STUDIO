// Review T27 (worker 41): expected failure for fix task T119. Windows starts
// the app at sign-in with Start minimized on (no splash, no window). If the
// user clicks the app while that start is still loading (before startApp has
// made the main window), handleSecondInstance sees no window and does nothing;
// the window that is made next stays hidden in the tray. The user's own start
// must always show the window (T25 box 3).

import { describe, it, expect, vi } from 'vitest';

const store: Record<string, unknown> = {
  backgroundCloseToTray: false,
  backgroundStartWithWindows: true,
  backgroundStartMinimized: true,
};

vi.mock('electron', () => ({
  app: { isPackaged: false, on: vi.fn(), quit: vi.fn(), getPath: () => '.', getAppPath: () => '.' },
  BrowserWindow: class {},
  Notification: class {
    static isSupported() {
      return false;
    }
  },
  dialog: {},
  ipcMain: { handle: vi.fn() },
}));
vi.mock('./services/settings-db', () => ({
  getValue: (k: string) => store[k],
  setValue: (k: string, v: unknown) => {
    store[k] = v;
  },
  migrateSensitiveSettings: vi.fn(),
}));
vi.mock('./services/render-queue', () => ({
  getRenderQueue: () => ({ list: () => [], paused: false, setPaused: () => ({ success: true }) }),
  subscribeRenderQueue: () => () => {},
  peekRunningJobs: () => 0,
}));
vi.mock('./services/updater/updater-service', () => ({
  getUpdaterState: () => ({ status: 'idle', installing: false, availableVersion: null }),
  subscribeUpdaterState: () => () => {},
  initUpdater: vi.fn(),
}));
vi.mock('./services/background/electron-tray', () => ({ makeElectronTray: () => ({ show: () => {}, destroy: () => {} }) }));
// The rest of app-main's imports are not used by handleSecondInstance.
vi.mock('./ipc/register', () => ({}));
vi.mock('./ipc/flush-guard', () => ({}));
vi.mock('./utils/paths', () => ({}));
vi.mock('./services/llm-init', () => ({}));
vi.mock('./services/image-init', () => ({}));
vi.mock('./services/video-init', () => ({}));
vi.mock('./services/stt/stt-init', () => ({}));
vi.mock('./services/studio/export-engines', () => ({}));
vi.mock('./services/sdimage-init', () => ({}));
vi.mock('./services/sdvideo-init', () => ({}));
vi.mock('./services/ai-runtime', () => ({}));
vi.mock('./services/python-models/threed-category', () => ({}));
vi.mock('./services/log-init', () => ({}));
vi.mock('./services/image-studio-migrate', () => ({}));
vi.mock('./services/video-studio-migrate', () => ({}));
vi.mock('./services/transcription-projects-migrate', () => ({}));
vi.mock('./services/render-queue-migrate', () => ({}));
vi.mock('./services/settings-migrate', () => ({}));
vi.mock('./services/ai-usage-migrate', () => ({}));
vi.mock('./services/flows-projects-migrate', () => ({}));
vi.mock('./services/download-manager/download-state-migrate', () => ({}));
vi.mock('./services/system-monitor', () => ({}));
vi.mock('./services/download-manager', () => ({}));
vi.mock('./services/shutdown', () => ({}));
vi.mock('./services/packages/pending-open', () => ({ packageFromArgv: () => null }));

describe('a user start during a start by Windows (T119)', () => {
  it('a second launch before the main window exists still makes the window show', async () => {
    const argv = process.argv;
    process.argv = [...argv, '--vidtsx-autostart'];
    try {
      const background = await import('./services/background');
      const appMain = await import('./app-main');
      // startApp: decide the start, make the tray, then (later) the window.
      expect(background.prepareStart(), 'setup: a start by Windows with Start minimized stays hidden').toBe(true);
      const createWindow = vi.fn();
      await background.initBackground({ getWindow: () => null, createWindow });
      // The user double-clicks VidTSX Studio while that start is still loading.
      appMain.handleSecondInstance(['VidTSX Studio.exe']);
      // The window startApp makes next must show, and no second window is made.
      expect(createWindow).not.toHaveBeenCalled();
      expect(background.showWindowAtStart(), 'the user start was lost: the window stays hidden').toBe(true);
    } finally {
      process.argv = argv;
    }
  });

  it('a start by Windows nobody clicks still stays in the tray (T119 fix keeps it)', async () => {
    vi.resetModules();
    const argv = process.argv;
    process.argv = [...argv, '--vidtsx-autostart'];
    try {
      const background = await import('./services/background');
      await import('./app-main');
      expect(background.prepareStart()).toBe(true);
      await background.initBackground({ getWindow: () => null, createWindow: vi.fn() });
      expect(background.showWindowAtStart()).toBe(false);
    } finally {
      process.argv = argv;
    }
  });
});
