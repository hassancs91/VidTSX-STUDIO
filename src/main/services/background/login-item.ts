// Registers the installed app to start at sign-in, or removes it (T25), and
// checks Windows took the change. Electron is injected for tests.

import { loginItemCall } from './start-rules';

export interface LoginItemApi {
  set(call: { openAtLogin: boolean; path: string; args: string[]; name: string }): void;
  /** Whether Windows now starts this exact command at sign-in. */
  isOn(call: { path: string; args: string[]; name: string }): boolean;
}

export type LoginItemResult = { ok: true; registered: boolean } | { ok: false; error: string };

export function applyLoginItem(api: LoginItemApi, startWithWindows: boolean, packaged: boolean, execPath: string): LoginItemResult {
  const call = loginItemCall(startWithWindows, packaged, execPath);
  if (!call) return { ok: true, registered: false };
  api.set(call);
  if (api.isOn(call) !== startWithWindows) {
    return {
      ok: false,
      error: startWithWindows
        ? 'Windows did not accept the start-up entry, so the app will not start with Windows.'
        : 'Windows did not remove the start-up entry. Turn it off in Windows Settings > Apps > Startup.',
    };
  }
  return { ok: true, registered: startWithWindows };
}
