// The name and icon Windows puts on this app's notifications. It looks them up
// by the app id. The installer's Start Menu shortcut answers for the installed
// app. A copy run from source has no such shortcut: Electron adds its own,
// named "Electron", under whatever id we set, which also renamed the installed
// app's notifications. So a source run gets its own id and registers the
// product name and icon for it (the registry entry wins over the shortcut).
// Imported by the bootstrap (main/index.ts): keep it free of heavy imports.

import { execFile } from 'child_process';
import { promisify } from 'util';

const run = promisify(execFile);

/** Same as `appId` in electron-builder.yml. */
export const INSTALLED_APP_ID = 'com.learnwithhasan.vidtsx-studio';
const SOURCE_APP_ID = `${INSTALLED_APP_ID}.dev`;
const PRODUCT_NAME = 'VidTSX Studio';

export function appUserModelId(isPackaged: boolean): string {
  return isPackaged ? INSTALLED_APP_ID : SOURCE_APP_ID;
}

/** A run from source on Windows: register the name and icon of its notifications (current user only). */
export async function registerSourceRunIdentity(
  deps: { isPackaged: boolean; platform: NodeJS.Platform; iconPath: string },
  reg: (args: string[]) => Promise<unknown> = (args) => run('reg', args, { windowsHide: true, timeout: 5_000 }),
): Promise<void> {
  if (deps.isPackaged || deps.platform !== 'win32') return;
  const key = `HKCU\\Software\\Classes\\AppUserModelId\\${SOURCE_APP_ID}`;
  await reg(['add', key, '/v', 'DisplayName', '/t', 'REG_SZ', '/d', PRODUCT_NAME, '/f']);
  await reg(['add', key, '/v', 'IconUri', '/t', 'REG_SZ', '/d', deps.iconPath, '/f']);
}
