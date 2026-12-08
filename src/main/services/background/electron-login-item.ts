// The real start-up entry: Electron's login-item calls (HKCU\...\Run on Windows), T25.

import { app } from 'electron';
import type { LoginItemApi } from './login-item';

export const electronLoginItem: LoginItemApi = {
  set: ({ openAtLogin, path, args, name }) => app.setLoginItemSettings({ openAtLogin, path, args, name }),
  isOn: ({ path, args }) => app.getLoginItemSettings({ path, args }).openAtLogin,
};
