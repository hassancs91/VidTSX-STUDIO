// Registers the installed app to start at sign-in, or removes it (T25), then
// reads Windows back. Electron is injected for tests.

import { loginItemCall } from './start-rules';

export interface LoginItemApi {
  set(call: { openAtLogin: boolean; path: string; args: string[]; name: string }): void;
  /** Whether Windows now lists this exact command at sign-in, and what was read (for the log). */
  isOn(call: { path: string; args: string[]; name: string }): { on: boolean; read: string };
}

/** `confirmed` is false when the read-back disagrees: the change is kept (Electron's
 *  read-back of a named entry is not reliable on every Windows) and the caller logs it. */
export type LoginItemResult =
  | { ok: true; registered: boolean; confirmed: boolean; readBack?: string }
  | { ok: false; error: string };

export function applyLoginItem(api: LoginItemApi, startWithWindows: boolean, packaged: boolean, execPath: string): LoginItemResult {
  const call = loginItemCall(startWithWindows, packaged, execPath);
  if (!call) return { ok: true, registered: false, confirmed: true };
  try {
    api.set(call);
  } catch {
    return {
      ok: false,
      error: startWithWindows
        ? 'Windows did not accept the start-up entry, so the app will not start with Windows.'
        : 'Windows did not remove the start-up entry. Turn it off in Windows Settings > Apps > Startup.',
    };
  }
  try {
    const seen = api.isOn(call);
    if (seen.on === startWithWindows) return { ok: true, registered: startWithWindows, confirmed: true };
    return { ok: true, registered: startWithWindows, confirmed: false, readBack: seen.read };
  } catch {
    return { ok: true, registered: startWithWindows, confirmed: false, readBack: 'the read-back failed' };
  }
}
