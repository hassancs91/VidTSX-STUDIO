// The app's one library-folder service, with its real settings, and the
// restart that applies a change. Everything with logic is in library-switch.ts.

import { app } from 'electron';
import { logEngine } from '../../../logging/log-engine';
import type { LibraryFolderRestartResponse } from '../../../shared/ipc/types';
import { packageFromArgv } from '../packages/pending-open';
import { AUTOSTART_ARG } from '../background/start-rules';
import {
  getConfiguredLibraryRoot,
  getDefaultLibraryRoot,
  onLibraryFolderMissing,
  setLibraryRootOverride,
} from './library-paths';
import { LibrarySwitchService } from './library-switch';
import { finishLibrarySwitch } from './library-switch-finish';
import { settingsSwitchStore } from './library-switch-plan';

const log = logEngine.createLogger('LibrarySwitch');

export const librarySwitch = new LibrarySwitchService({
  store: settingsSwitchStore,
  currentRoot: getConfiguredLibraryRoot,
  defaultRoot: getDefaultLibraryRoot,
});

// Many calls can hit a missing folder at once; the screens need one message.
let missingToldAt = 0;
onLibraryFolderMissing((root) => {
  if (Date.now() - missingToldAt < 1_000) return;
  missingToldAt = Date.now();
  log.warn('The library folder is missing', { root });
  librarySwitch.emit();
});

/** At startup, right after the settings are ready and before anything reads the library. */
export async function finishLibrarySwitchAtStartup(): Promise<void> {
  try {
    await finishLibrarySwitch({
      store: settingsSwitchStore,
      currentRoot: getConfiguredLibraryRoot,
      setOverride: setLibraryRootOverride,
    });
  } catch (err) {
    log.error('Could not read or save the library folder change', err);
  }
}

/** What the next start is given: not the sign-in flag (it could stay in the tray) and not a package to open again. */
export function restartArgs(argv: readonly string[]): string[] {
  return argv.slice(1).filter((arg) => arg !== AUTOSTART_ARG && packageFromArgv([argv[0], arg]) === null);
}

/** Restart so the change applies. Waits when work is running, unless forced. */
export async function restartForLibraryFolder(force: boolean): Promise<LibraryFolderRestartResponse> {
  if (settingsSwitchStore.getPlan()?.status !== 'ready') {
    return { success: false, error: 'There is no folder change to finish.' };
  }
  const { getUpdateBlockers } = await import('../updater/update-gate');
  const blockers = await getUpdateBlockers();
  if (blockers.length > 0 && !force) return { success: false, blockers };
  const { beginRestart } = await import('../background');
  const { keepUpdateForLater } = await import('../updater/updater-service');
  // An update installing on this quit would replace the app while it starts again.
  keepUpdateForLater();
  beginRestart();
  log.info('Restarting to change the library folder', { force });
  app.relaunch({ args: restartArgs(process.argv) });
  app.quit();
  return { success: true };
}
