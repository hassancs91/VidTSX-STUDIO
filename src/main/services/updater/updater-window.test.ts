// T143: updater pushes go to the main window as it is now, not the first one.
import { EventEmitter } from 'node:events';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { BrowserWindow } from 'electron';

vi.mock('electron', () => ({ app: { getVersion: () => '1.6.0', isPackaged: false, on: vi.fn() } }));
vi.mock('electron-updater', () => ({ autoUpdater: new EventEmitter(), CancellationToken: class {} }));
vi.mock('../settings', () => ({
  getUpdateAutoDownload: async () => true,
  getUpdateChannel: async () => 'stable',
  getUpdateSkippedVersion: async () => null,
  setUpdateAutoDownload: async () => undefined,
  setUpdateChannel: async () => undefined,
  setUpdateSkippedVersion: async () => undefined,
}));
vi.mock('./update-gate', () => ({ getUpdateBlockers: async () => [] }));
vi.mock('./update-install', () => ({ runInstall: vi.fn() }));
vi.mock('./update-test-seam', () => ({ FAKE_UPDATE_VERSION: '9.9.9', fakeQuitAndInstall: vi.fn(), fakeUpdateReady: () => false }));
vi.mock('../../../logging/log-engine', () => {
  const logger = { warn: vi.fn(), info: vi.fn(), error: vi.fn() };
  return { logEngine: { ...logger, createLogger: () => logger } };
});

import { getUpdaterState, initUpdater, setPrefs } from './updater-service';
import { resetMainWindowForTests, setMainWindow } from '../main-window';
import { IPC } from '../../../shared/ipc/channels';

function fakeWindow() {
  const win = new EventEmitter() as EventEmitter & {
    destroyed: boolean;
    failSend: boolean;
    states: unknown[];
    isDestroyed(): boolean;
    webContents: { isDestroyed(): boolean; send(channel: string, payload: { state: unknown }): void };
  };
  win.destroyed = false;
  win.failSend = false;
  win.states = [];
  win.isDestroyed = () => win.destroyed;
  win.webContents = {
    isDestroyed: () => win.destroyed,
    send: (channel, payload) => {
      if (win.failSend) throw new Error('Object has been destroyed');
      if (channel === IPC.UPDATER_STATE) win.states.push(payload.state);
    },
  };
  const close = () => {
    win.destroyed = true;
    win.emit('closed');
  };
  return { win, asWindow: win as unknown as BrowserWindow, close };
}

describe('updater pushes follow the main window (T143)', () => {
  beforeEach(() => resetMainWindowForTests());

  it('a window made again after the first one closed gets the next push', async () => {
    const first = fakeWindow();
    setMainWindow(first.asWindow);
    initUpdater();
    await vi.waitFor(() => expect(getUpdaterState().status).toBe('unsupported'));
    expect(first.win.states.length).toBeGreaterThan(0);

    first.close();
    const second = fakeWindow();
    setMainWindow(second.asWindow);
    const before = first.win.states.length;
    await setPrefs({ autoDownload: false });
    expect(first.win.states.length).toBe(before);
    expect(second.win.states).toEqual([expect.objectContaining({ autoDownload: false })]);
  });

  it('a window destroyed mid-push does not throw; the state still changes', async () => {
    const { win, asWindow } = fakeWindow();
    setMainWindow(asWindow);
    win.failSend = true;
    await expect(setPrefs({ autoDownload: true })).resolves.toEqual(expect.objectContaining({ autoDownload: true }));
    expect(getUpdaterState().autoDownload).toBe(true);
  });
});
