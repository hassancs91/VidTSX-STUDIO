import { EventEmitter } from 'node:events';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { BrowserWindow } from 'electron';

// No GPU query: nvidia-smi "is missing".
vi.mock('child_process', () => ({
  execFile: (_bin: string, _args: string[], _opts: unknown, cb: (err: Error | null, out: string) => void) => cb(new Error('not found'), ''),
}));
vi.mock('../../logging/log-engine', () => ({
  logEngine: { createLogger: () => ({ warn: vi.fn(), info: vi.fn(), error: vi.fn() }) },
}));

import { initSystemMonitor, stopSystemMonitor } from './system-monitor';
import { resetMainWindowForTests, setMainWindow } from './main-window';
import { IPC } from '../../shared/ipc/channels';

function fakeWindow(visible = true) {
  const win = new EventEmitter() as EventEmitter & {
    destroyed: boolean;
    visible: boolean;
    sends: number;
    failSend: boolean;
    isDestroyed(): boolean;
    isVisible(): boolean;
    isMinimized(): boolean;
    webContents: { isDestroyed(): boolean; send(channel: string): void };
  };
  win.destroyed = false;
  win.visible = visible;
  win.sends = 0;
  win.failSend = false;
  win.isDestroyed = () => win.destroyed;
  win.isVisible = () => win.visible;
  win.isMinimized = () => false;
  win.webContents = {
    isDestroyed: () => win.destroyed,
    send: (channel) => {
      if (win.failSend) throw new Error('Object has been destroyed');
      if (channel === IPC.SYSTEM_MONITOR_DATA) win.sends += 1;
    },
  };
  const close = () => {
    win.destroyed = true;
    win.emit('closed');
  };
  return { win, asWindow: win as unknown as BrowserWindow, close };
}

describe('the resource meter follows the main window (T143)', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    resetMainWindowForTests();
  });
  afterEach(() => {
    stopSystemMonitor();
    vi.useRealTimers();
  });

  it('keeps sending to a window made again after the first one closed', async () => {
    const first = fakeWindow();
    setMainWindow(first.asWindow);
    initSystemMonitor();
    await vi.advanceTimersByTimeAsync(2000);
    expect(first.win.sends).toBe(1);

    first.close();
    await vi.advanceTimersByTimeAsync(4000);
    expect(first.win.sends).toBe(1);

    // Made hidden, then shown (as showMainWindow does).
    const second = fakeWindow(false);
    setMainWindow(second.asWindow);
    await vi.advanceTimersByTimeAsync(2000);
    expect(second.win.sends, 'paused while the new window is hidden').toBe(0);
    second.win.visible = true;
    second.win.emit('show');
    await vi.advanceTimersByTimeAsync(4000);
    expect(second.win.sends).toBe(2);
  });

  it('pauses while the current window is hidden in the tray', async () => {
    const { win, asWindow } = fakeWindow();
    setMainWindow(asWindow);
    initSystemMonitor();
    win.visible = false;
    win.emit('hide');
    await vi.advanceTimersByTimeAsync(6000);
    expect(win.sends).toBe(0);
  });

  it('a window destroyed mid-push does not throw or stop the meter', async () => {
    const first = fakeWindow();
    setMainWindow(first.asWindow);
    initSystemMonitor();
    first.win.failSend = true;
    await expect(vi.advanceTimersByTimeAsync(4000)).resolves.not.toThrow();
    const second = fakeWindow();
    setMainWindow(second.asWindow);
    await vi.advanceTimersByTimeAsync(2000);
    expect(second.win.sends).toBe(1);
  });
});
