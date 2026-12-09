// T142: the start-with-Windows read-back recognises the app's own Run value.
import { describe, expect, it } from 'vitest';
import { parseRegQueryValue, runCommandMatches } from './run-value';

const EXE = 'C:\\Users\\upgrader\\AppData\\Local\\Programs\\VidTSX Studio\\VidTSX Studio.exe';
const ARGS = ['--vidtsx-autostart'];
// What `reg query HKCU\...\Run /v "VidTSX Studio"` prints for a working entry.
const OUTPUT = `\r\nHKEY_CURRENT_USER\\Software\\Microsoft\\Windows\\CurrentVersion\\Run\r\n    VidTSX Studio    REG_SZ    "${EXE}" --vidtsx-autostart\r\n\r\n`;

describe('Run value read-back (T142)', () => {
  it('a Run value with our name, exe and --vidtsx-autostart counts as confirmed', () => {
    const data = parseRegQueryValue(OUTPUT, 'VidTSX Studio');
    expect(data).toBe(`"${EXE}" --vidtsx-autostart`);
    expect(runCommandMatches(data as string, EXE, ARGS)).toBe(true);
    // Path case and slashes do not matter on Windows.
    expect(runCommandMatches(data as string, EXE.toLowerCase().replace(/\\/g, '/'), ARGS)).toBe(true);
  });

  it('a missing value is not confirmed', () => {
    expect(parseRegQueryValue('', 'VidTSX Studio')).toBeNull();
    expect(parseRegQueryValue(OUTPUT, 'Other App')).toBeNull();
  });

  it('a value for another exe or without our argument is not confirmed', () => {
    expect(runCommandMatches(`"C:\\Old\\VidTSX Studio.exe" --vidtsx-autostart`, EXE, ARGS)).toBe(false);
    expect(runCommandMatches(`"${EXE}"`, EXE, ARGS)).toBe(false);
    expect(runCommandMatches(`"${EXE}" --vidtsx-autostart --other`, EXE, ARGS)).toBe(false);
    expect(runCommandMatches(`"${EXE} --vidtsx-autostart`, EXE, ARGS)).toBe(false);
  });

  it('an unquoted command without spaces is read too', () => {
    expect(runCommandMatches('C:\\App\\app.exe --vidtsx-autostart', 'C:\\App\\app.exe', ARGS)).toBe(true);
  });
});
