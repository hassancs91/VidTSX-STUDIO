// Start with Windows (T25), pure: how a start by Windows is told from a start
// by the user, whether it opens a window, and what to register with Windows.

import type { BackgroundSettings } from '../../../shared/ipc/types';

/** Added to the command Windows runs at sign-in; a user's own start never has it. */
export const AUTOSTART_ARG = '--vidtsx-autostart';
/** The value's name under HKCU\...\Run (set explicitly, never the AppUserModelId default). */
export const LOGIN_ITEM_NAME = 'VidTSX Studio';

export function startedByWindows(argv: readonly string[]): boolean {
  return argv.includes(AUTOSTART_ARG);
}

/** Only a start by Windows with both settings on stays in the tray; any other start shows the window. */
export function startsHidden(settings: BackgroundSettings, byWindows: boolean): boolean {
  return byWindows && settings.startWithWindows && settings.startMinimized;
}

export interface LoginItemCall {
  openAtLogin: boolean;
  path: string;
  args: string[];
  name: string;
}

/** What to tell Windows for these settings; null in a development copy, which registers nothing. */
export function loginItemCall(startWithWindows: boolean, packaged: boolean, execPath: string): LoginItemCall | null {
  if (!packaged) return null;
  return { openAtLogin: startWithWindows, path: execPath, args: [AUTOSTART_ARG], name: LOGIN_ITEM_NAME };
}
