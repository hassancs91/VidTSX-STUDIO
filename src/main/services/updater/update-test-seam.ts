// App tests only (T26), never in an installed copy: VIDTSX_E2E_UPDATE=ready in
// an unpackaged build pretends update 9.9.9 is downloaded, and "installing" it
// writes a marker file and quits normally. Nothing is downloaded or installed.

import { app } from 'electron';
import { writeFileSync } from 'fs';
import path from 'path';

export const FAKE_UPDATE_VERSION = '9.9.9';
export const FAKE_INSTALL_MARKER = 'e2e-update-installed.txt';

export function fakeUpdateReady(): boolean {
  return !app.isPackaged && process.env.VIDTSX_E2E_UPDATE === 'ready';
}

/** Stands in for quitAndInstall: the normal quit sequence, plus a marker the test reads. */
export function fakeQuitAndInstall(): void {
  writeFileSync(path.join(app.getPath('userData'), FAKE_INSTALL_MARKER), `installed ${FAKE_UPDATE_VERSION} at ${new Date().toISOString()}\n`, 'utf8');
  app.quit();
}
