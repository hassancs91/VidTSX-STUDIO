import { EventEmitter } from 'node:events';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { BrowserWindow } from 'electron';

const logged = vi.hoisted(() => ({ warn: vi.fn() }));
vi.mock('../../logging/log-engine', () => ({
  logEngine: { createLogger: () => ({ warn: logged.warn, info: vi.fn(), error: vi.fn() }) },
}));

import { getMainWindow, onMainWindowChange, resetMainWindowForTests, sendToMainWindow, setMainWindow } from './main-window';

/** A stand-in BrowserWindow: events, isDestroyed, and a page that records sends. */
function fakeWindow() {
  const win = new EventEmitter() as EventEmitter & {
    destroyed: boolean;
    sent: Array<[string, unknown]>;
    isDestroyed(): boolean;
    webContents: { isDestroyed(): boolean; send(channel: string, payload: unknown): void };
  };
  win.destroyed = false;
  win.sent = [];
  win.isDestroyed = () => win.destroyed;
  win.webContents = {
    isDestroyed: () => win.destroyed,
    send: (channel, payload) => {
      if (win.destroyed) throw new Error('Object has been destroyed');
      win.sent.push([channel, payload]);
    },
  };
  /** The window closes as Electron's would: destroyed, then 'closed'. */
  const close = () => {
    win.destroyed = true;
    win.emit('closed');
  };
  return { win, asWindow: win as unknown as BrowserWindow, close };
}

describe('the current main window (T143)', () => {
  beforeEach(() => {
    resetMainWindowForTests();
    logged.warn.mockClear();
  });

  it('pushes go to the window made last, and a closed window is forgotten', () => {
    const first = fakeWindow();
    const changes: Array<BrowserWindow | null> = [];
    onMainWindowChange((w) => changes.push(w));

    setMainWindow(first.asWindow);
    expect(sendToMainWindow('updater:state', { n: 1 })).toBe(true);
    first.close();
    expect(getMainWindow()).toBeNull();
    expect(sendToMainWindow('updater:state', { n: 2 })).toBe(false);

    const second = fakeWindow();
    setMainWindow(second.asWindow);
    expect(sendToMainWindow('updater:state', { n: 3 })).toBe(true);

    expect(first.win.sent).toEqual([['updater:state', { n: 1 }]]);
    expect(second.win.sent).toEqual([['updater:state', { n: 3 }]]);
    expect(changes).toEqual([first.asWindow, null, second.asWindow]);
  });

  it('an old window closing late does not clear the new one', () => {
    const first = fakeWindow();
    const second = fakeWindow();
    setMainWindow(first.asWindow);
    setMainWindow(second.asWindow);
    first.close();
    expect(getMainWindow()).toBe(second.asWindow);
  });

  it('a window destroyed mid-push drops the push without throwing, and logs it', () => {
    const { win, asWindow } = fakeWindow();
    setMainWindow(asWindow);
    // Destroyed between the checks and the send (no 'closed' event yet).
    win.webContents.isDestroyed = () => false;
    win.destroyed = true;
    win.isDestroyed = () => false;
    expect(() => sendToMainWindow('system:monitor:data', {})).not.toThrow();
    expect(sendToMainWindow('system:monitor:data', {})).toBe(false);
    expect(logged.warn).toHaveBeenCalledWith('A push to the main window was dropped', expect.objectContaining({ channel: 'system:monitor:data' }));
  });

  it('a destroyed window that never sent closed is not handed out', () => {
    const { win, asWindow } = fakeWindow();
    setMainWindow(asWindow);
    win.destroyed = true;
    expect(getMainWindow()).toBeNull();
    expect(sendToMainWindow('updater:state', {})).toBe(false);
  });

  it('a listener that throws does not stop the others', () => {
    const heard = vi.fn();
    onMainWindowChange(() => {
      throw new Error('boom');
    });
    onMainWindowChange(heard);
    const { asWindow } = fakeWindow();
    expect(() => setMainWindow(asWindow)).not.toThrow();
    expect(heard).toHaveBeenCalledWith(asWindow);
    expect(logged.warn).toHaveBeenCalledWith('A main-window listener failed', { error: 'boom' });
  });

  it('no window yet: nothing is sent', () => {
    expect(sendToMainWindow('updater:state', {})).toBe(false);
  });
});
