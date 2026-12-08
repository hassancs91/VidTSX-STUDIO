// The real start-up entry: Electron's login-item calls (HKCU\...\Run on Windows), T25.

import { app } from 'electron';
import type { LoginItemApi } from './login-item';

export const electronLoginItem: LoginItemApi = {
  set: ({ openAtLogin, path, args, name }) => app.setLoginItemSettings({ openAtLogin, path, args, name }),
  // `openAtLogin` only looks at a value named after the AppUserModelId; ours has its
  // own name, so look among the entries for this executable as well.
  isOn: ({ path, args, name }) => {
    const settings = app.getLoginItemSettings({ path, args });
    return settings.openAtLogin || settings.executableWillLaunchAtLogin || (settings.launchItems ?? []).some((item) => item.name === name);
  },
};
