// Quiet windows (development builds only, VIDTSX_QUIET_WINDOWS=1): the app runs
// and paints as usual, but its windows sit past the edge of the monitors, never take
// the keyboard focus, have no taskbar button, and it raises no Windows
// notification, so app tests do not interrupt whoever is using the PC.
// Never active in an installed copy. A window must be made with `show: false`
// and then shown: one born visible is on screen before this can move it.
import { app, Notification, screen, type BrowserWindow } from 'electron';

interface DisplayArea { bounds: { x: number; y: number; width: number; height: number } }

export function quietWindowsOn(packaged: boolean, env: NodeJS.ProcessEnv): boolean {
  return !packaged && env.VIDTSX_QUIET_WINDOWS === '1';
}

/**
 * Where a quiet window's top left corner goes: the last pixel of the bottom
 * right corner of the rightmost monitor, so the rest of it is past every
 * monitor. One pixel (its transparent border, under the taskbar) must stay on
 * a monitor: Windows drops the frame of a window resized while it touches
 * none, and the page then gets 16x39 px more than the size asked for.
 */
export function parkingPoint(displays: readonly DisplayArea[]): { x: number; y: number } {
  const right = Math.max(...displays.map((d) => d.bounds.x + d.bounds.width));
  const atRight = displays.filter((d) => d.bounds.x + d.bounds.width === right);
  const bottom = Math.max(...atRight.map((d) => d.bounds.y + d.bounds.height));
  return { x: right - 1, y: bottom - 1 };
}

/** Every way the app (or a test) brings this window forward shows it off screen instead, without activating it. */
export function makeWindowQuiet(win: BrowserWindow): void {
  const showQuietly = (): void => {
    const { x, y } = parkingPoint(screen.getAllDisplays());
    win.setPosition(x, y);
    win.showInactive();
  };
  // Windows never activates such a window, and gives it no taskbar button.
  win.setFocusable(false);
  win.show = showQuietly;
  win.restore = showQuietly;
  win.focus = () => {};
  win.moveTop = () => {};
}

/** Call once, before Electron's `ready`. Does nothing unless quiet windows are on. */
export function installQuietWindows(): void {
  if (!quietWindowsOn(app.isPackaged, process.env)) return;
  // Windows reports an off-screen window as covered, and Chromium then stops
  // painting it: clicks and screenshots would wait forever.
  const disabled = [app.commandLine.getSwitchValue('disable-features'), 'CalculateNativeWinOcclusion'];
  app.commandLine.appendSwitch('disable-features', disabled.filter(Boolean).join(','));
  app.commandLine.appendSwitch('disable-backgrounding-occluded-windows');
  app.commandLine.appendSwitch('disable-renderer-backgrounding');
  app.on('browser-window-created', (_event, win) => makeWindowQuiet(win));
  Notification.prototype.show = () => {};
}
