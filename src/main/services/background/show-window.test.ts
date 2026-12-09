// T141: a page that calls window.close() destroys the main window while the
// app keeps running in the tray. A second launch and the tray's Open must then
// make a new main window and show it, never leave the app windowless.

import { describe, it, expect, vi, beforeEach } from 'vitest';

const store: Record<string, unknown> = { backgroundCloseToTray: true };

vi.mock('electron', () => ({
  app: { isPackaged: false, on: vi.fn(), quit: vi.fn(), getPath: () => '.', getAppPath: () => '.' },
  Notification: class {
    static isSupported() {
      return false;
    }
  },
  dialog: {},
  ipcMain: { handle: vi.fn() },
}));
vi.mock('../settings-db', () => ({
  getValue: (k: string) => store[k],
  setValue: (k: string, v: unknown) => {
    store[k] = v;
  },
  migrateSensitiveSettings: vi.fn(),
}));
vi.mock('../render-queue', () => ({
  getRenderQueue: () => ({ list: () => [], paused: false, setPaused: () => ({ success: true }) }),
  subscribeRenderQueue: () => () => {},
  peekRunningWork: () => ({ queue: 0, attached: 0 }),
}));
vi.mock('../updater/updater-service', () => ({
  getUpdaterState: () => ({ status: 'idle', installing: false, availableVersion: null }),
  subscribeUpdaterState: () => () => {},
}));
vi.mock('./electron-tray', () => ({ makeElectronTray: () => ({ show: () => {}, destroy: () => {} }) }));

interface FakeWindow {
  isDestroyed: () => boolean;
  isMinimized: () => boolean;
  isVisible: () => boolean;
  restore: ReturnType<typeof vi.fn>;
  show: ReturnType<typeof vi.fn>;
  focus: ReturnType<typeof vi.fn>;
}

function fakeWindow(state: { destroyed?: boolean; visible?: boolean } = {}): FakeWindow {
  return {
    isDestroyed: () => state.destroyed ?? false,
    isMinimized: () => false,
    isVisible: () => state.visible ?? false,
    restore: vi.fn(),
    show: vi.fn(),
    focus: vi.fn(),
  };
}

type Background = typeof import('./index');

async function setUp(current: FakeWindow | null, createWindow: () => FakeWindow): Promise<Background> {
  vi.resetModules();
  const background = await import('./index');
  await background.initBackground({
    getWindow: () => current as never,
    createWindow: createWindow as never,
  });
  return background;
}

describe('the main window comes back after its page closed it (T141)', () => {
  beforeEach(() => {
    process.env.VIDTSX_E2E_TRAY = '1';
  });

  it("the tray's Open makes a new window when the old one is destroyed", async () => {
    const made = fakeWindow();
    const createWindow = vi.fn(() => made);
    await setUp(fakeWindow({ destroyed: true }), createWindow);
    const tray = (globalThis as Record<string, unknown>).__vidtsxTray as { act: (a: string) => void };
    tray.act('open');
    expect(createWindow).toHaveBeenCalledTimes(1);
    expect(made.show).toHaveBeenCalled();
    expect(made.focus).toHaveBeenCalled();
  });

  it('a second launch after the window was made and then destroyed (getWindow null) makes and shows a new one', async () => {
    const made = fakeWindow();
    const createWindow = vi.fn(() => made);
    const background = await setUp(null, createWindow);
    background.showWindowForUserStart(true);
    expect(createWindow).toHaveBeenCalledTimes(1);
    expect(made.show).toHaveBeenCalled();
  });

  it('a second launch with a live hidden window shows that window and makes none', async () => {
    const live = fakeWindow();
    const createWindow = vi.fn(() => fakeWindow());
    const background = await setUp(live, createWindow);
    background.showWindowForUserStart(true);
    expect(createWindow).not.toHaveBeenCalled();
    expect(live.show).toHaveBeenCalled();
  });

  it('a second launch before startApp made the window makes none (T119 keeps its path)', async () => {
    const createWindow = vi.fn(() => fakeWindow());
    const background = await setUp(null, createWindow);
    background.showWindowForUserStart(false);
    expect(createWindow).not.toHaveBeenCalled();
    expect(background.showWindowAtStart()).toBe(true);
  });

  it('a window that cannot be made again is logged, not thrown into the tray or second-launch handler', async () => {
    const createWindow = vi.fn(() => {
      throw new Error('window creation failed');
    });
    const background = await setUp(null, createWindow);
    expect(() => background.showWindowForUserStart(true)).not.toThrow();
    expect(createWindow).toHaveBeenCalledTimes(1);
  });
});
