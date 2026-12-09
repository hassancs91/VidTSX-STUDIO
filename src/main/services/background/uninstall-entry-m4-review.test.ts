// Review T27 (worker 41): expected failure for fix task T120. Start with
// Windows writes a value named "VidTSX Studio" under HKCU\...\Run. Nothing in
// the installer removes it on uninstall (no nsis `include` script), so an
// uninstalled app leaves a start-up entry pointing at a missing program.

import { describe, it, expect } from 'vitest';
import fs from 'fs';
import path from 'path';
import { LOGIN_ITEM_NAME } from './start-rules';

const ROOT = path.resolve(__dirname, '..', '..', '..', '..');

describe('uninstall removes the start-with-Windows entry (T120)', () => {
  it('the NSIS uninstaller deletes the Run value the app registers', () => {
    // CRLF-safe (T146): GitHub's Windows runner checks files out with CRLF, and
    // a captured carriage return made the include path a file that does not exist.
    const yml = fs.readFileSync(path.join(ROOT, 'electron-builder.yml'), 'utf8').replace(/\r\n/g, '\n');
    const nsis = yml.slice(yml.indexOf('\nnsis:'));
    const include = /\n {2}include:\s*"?([^"\n]+)"?/.exec(nsis.slice(0, nsis.indexOf('\n', 1) + 2000))?.[1];
    expect(include, 'nsis.include is not set').toBeTruthy();
    const script = fs.readFileSync(path.join(ROOT, include as string), 'utf8');
    expect(script).toMatch(/customUnInstall/);
    expect(script).toMatch(/DeleteRegValue\s+HKCU\s+"Software\\Microsoft\\Windows\\CurrentVersion\\Run"/);
    expect(script).toContain(LOGIN_ITEM_NAME);
  });

  it('keeps the entry on an update (the delete is skipped when the uninstaller runs for an update)', () => {
    const script = fs.readFileSync(path.join(ROOT, 'resources', 'installer.nsh'), 'utf8');
    const body = script.slice(script.indexOf('!macro customUnInstall'), script.indexOf('!macroend'));
    expect(body.indexOf('${ifNot} ${isUpdated}')).toBeGreaterThan(-1);
    expect(body.indexOf('${ifNot} ${isUpdated}')).toBeLessThan(body.indexOf('DeleteRegValue'));
  });
});
