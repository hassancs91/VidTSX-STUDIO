// The real start-up entry: Electron's login-item calls (HKCU\...\Run on Windows), T25.
// The read-back also reads the Run value itself (T142).

import { app } from 'electron';
import { execFileSync } from 'node:child_process';
import type { LoginItemApi } from './login-item';
import { parseRegQueryValue, RUN_KEY, runCommandMatches } from './run-value';

/** Our Run value's command, or null when it is not there (reg exits 1) or this is not Windows. */
function readRunValue(name: string): string | null {
  if (process.platform !== 'win32') return null;
  try {
    const out = execFileSync('reg', ['query', RUN_KEY, '/v', name], { encoding: 'utf8', windowsHide: true, timeout: 5_000 });
    return parseRegQueryValue(out, name);
  } catch {
    return null;
  }
}

export const electronLoginItem: LoginItemApi = {
  set: ({ openAtLogin, path, args, name }) => app.setLoginItemSettings({ openAtLogin, path, args, name }),
  // `openAtLogin` only looks at a value named after the AppUserModelId; ours has its
  // own name, so look among the entries for this executable and at the value itself.
  isOn: ({ path, args, name }) => {
    const settings = app.getLoginItemSettings({ path, args });
    const listed = settings.openAtLogin || settings.executableWillLaunchAtLogin || (settings.launchItems ?? []).some((item) => item.name === name);
    const value = readRunValue(name);
    const valueOn = value !== null && runCommandMatches(value, path, args);
    return {
      on: listed || valueOn,
      read: `Electron ${listed ? 'lists' : 'does not list'} the entry; Run value ${value === null ? 'missing' : `"${value}"${valueOn ? '' : ' (another command)'}`}`,
    };
  },
};
