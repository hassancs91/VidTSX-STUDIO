import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { BrowserWindow } from 'electron';

const electron = vi.hoisted(() => ({
  app: { isPackaged: false, on: vi.fn(), commandLine: { appendSwitch: vi.fn(), getSwitchValue: vi.fn(() => '') } },
  screen: { getAllDisplays: vi.fn(() => [{ bounds: { x: 0, y: 0, width: 1920, height: 1080 } }, { bounds: { x: 1920, y: 0, width: 2560, height: 1440 } }]) },
  Notification: class { show(): void { throw new Error('a real notification'); } },
}));
vi.mock('electron', () => electron);

import { installQuietWindows, makeWindowQuiet, parkingPoint, quietWindowsOn } from './quiet-windows';

function fakeWindow() {
  const native = { show: vi.fn(), focus: vi.fn(), restore: vi.fn(), moveTop: vi.fn() };
  const win = { ...native, showInactive: vi.fn(), setPosition: vi.fn(), setFocusable: vi.fn() };
  return { native, win, asWindow: win as unknown as BrowserWindow };
}

beforeEach(() => {
  vi.clearAllMocks();
  electron.app.isPackaged = false;
  vi.unstubAllEnvs();
});

describe('quiet windows', () => {
  it('is on only in a development build that asks for it', () => {
    expect(quietWindowsOn(false, { VIDTSX_QUIET_WINDOWS: '1' })).toBe(true);
    expect(quietWindowsOn(false, {})).toBe(false);
    expect(quietWindowsOn(false, { VIDTSX_QUIET_WINDOWS: '0' })).toBe(false);
    expect(quietWindowsOn(true, { VIDTSX_QUIET_WINDOWS: '1' })).toBe(false);
  });

  it('parks windows on the last pixel of the rightmost monitor, the lower one when two are stacked', () => {
    const main = { bounds: { x: 0, y: 0, width: 1920, height: 1080 } };
    expect(parkingPoint([main])).toEqual({ x: 1919, y: 1079 });
    expect(parkingPoint([main, { bounds: { x: -2560, y: 0, width: 2560, height: 1440 } }])).toEqual({ x: 1919, y: 1079 });
    expect(parkingPoint([main, { bounds: { x: 0, y: 1080, width: 1920, height: 1080 } }])).toEqual({ x: 1919, y: 2159 });
  });

  it('shows, restores and focuses a window without activating it', () => {
    const { native, win, asWindow } = fakeWindow();
    makeWindowQuiet(asWindow);
    asWindow.show();
    asWindow.restore();
    asWindow.focus();
    asWindow.moveTop();
    expect(win.setFocusable).toHaveBeenCalledWith(false);
    expect(win.showInactive).toHaveBeenCalledTimes(2);
    expect(win.setPosition).toHaveBeenCalledWith(4479, 1439);
    for (const fn of Object.values(native)) expect(fn).not.toHaveBeenCalled();
  });

  it('changes nothing in an installed copy, even with the variable set', () => {
    vi.stubEnv('VIDTSX_QUIET_WINDOWS', '1');
    electron.app.isPackaged = true;
    installQuietWindows();
    expect(electron.app.on).not.toHaveBeenCalled();
    expect(electron.app.commandLine.appendSwitch).not.toHaveBeenCalled();
    expect(() => new electron.Notification().show()).toThrow('a real notification');
  });

  it('keeps off-screen windows painting and raises no notification', () => {
    vi.stubEnv('VIDTSX_QUIET_WINDOWS', '1');
    electron.app.commandLine.getSwitchValue.mockReturnValueOnce('Other');
    installQuietWindows();
    expect(electron.app.commandLine.appendSwitch).toHaveBeenCalledWith('disable-features', 'Other,CalculateNativeWinOcclusion');
    expect(electron.app.on).toHaveBeenCalledWith('browser-window-created', expect.any(Function));
    expect(() => new electron.Notification().show()).not.toThrow();
  });
});
