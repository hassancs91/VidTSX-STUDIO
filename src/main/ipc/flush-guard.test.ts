import { EventEmitter } from 'node:events';
import { describe, expect, it, vi } from 'vitest';

vi.mock('electron', () => ({ ipcMain: { handle: vi.fn() } }));

import { installQuitFlushGuard } from './flush-guard';

function fakeWindow() {
  const win = new EventEmitter() as EventEmitter & { webContents: { send: ReturnType<typeof vi.fn> }; isDestroyed(): boolean; close(): void };
  win.webContents = { send: vi.fn() };
  win.isDestroyed = () => false;
  win.close = vi.fn();
  return win;
}

function closeEvent() {
  let prevented = false;
  return { preventDefault: () => { prevented = true; }, get prevented() { return prevented; } };
}

describe('quit-flush guard with close to the tray (T24)', () => {
  it('leaves a hiding close alone and stays armed for the real close', () => {
    const win = fakeWindow();
    let hides = true;
    installQuitFlushGuard(win as never, () => hides);
    const hide = closeEvent();
    win.emit('close', hide);
    expect(hide.prevented).toBe(false);
    expect(win.webContents.send).not.toHaveBeenCalled();
    hides = false;
    const real = closeEvent();
    win.emit('close', real);
    expect(real.prevented).toBe(true);
    expect(win.webContents.send).toHaveBeenCalledTimes(1);
  });

  it('defers a real close for the flush as before', () => {
    const win = fakeWindow();
    installQuitFlushGuard(win as never);
    const first = closeEvent();
    win.emit('close', first);
    expect(first.prevented).toBe(true);
    expect(win.webContents.send).toHaveBeenCalledTimes(1);
  });
});
