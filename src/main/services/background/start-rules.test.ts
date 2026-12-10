import { describe, expect, it } from 'vitest';
import { AUTOSTART_ARG, LOGIN_ITEM_NAME, loginItemCall, startedByWindows, startsHidden } from './start-rules';

const settings = (startWithWindows: boolean, startMinimized: boolean) => ({ closeToTray: false, startWithWindows, startMinimized });

describe('start with Windows rules', () => {
  it('tells a start by Windows (its argument) from a start by the user', () => {
    expect(startedByWindows(['C:\\VidTSX\\VidTSX Studio.exe', AUTOSTART_ARG])).toBe(true);
    expect(startedByWindows(['C:\\VidTSX\\VidTSX Studio.exe'])).toBe(false);
    expect(startedByWindows(['C:\\VidTSX\\VidTSX Studio.exe', 'D:\\a project.vidtsx'])).toBe(false);
  });

  it('stays hidden only for a start by Windows with both settings on', () => {
    expect(startsHidden(settings(true, true), true)).toBe(true);
    expect(startsHidden(settings(true, true), false)).toBe(false);
    expect(startsHidden(settings(true, false), true)).toBe(false);
    expect(startsHidden(settings(false, true), true)).toBe(false);
  });

  it('registers the installed app with its start argument, and removes it', () => {
    expect(loginItemCall(true, true, 'C:\\VidTSX\\VidTSX Studio.exe')).toEqual({ openAtLogin: true, path: 'C:\\VidTSX\\VidTSX Studio.exe', args: [AUTOSTART_ARG], name: LOGIN_ITEM_NAME });
    expect(loginItemCall(false, true, 'C:\\VidTSX\\VidTSX Studio.exe')).toMatchObject({ openAtLogin: false });
  });

  it('a development copy registers nothing', () => {
    expect(loginItemCall(true, false, 'electron.exe')).toBeNull();
    expect(loginItemCall(false, false, 'electron.exe')).toBeNull();
  });
});
