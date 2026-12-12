import { readFileSync } from 'fs';
import { describe, expect, it, vi } from 'vitest';
import { INSTALLED_APP_ID, appUserModelId, registerSourceRunIdentity } from './app-identity';

const ICON = 'D:\\repo\\resources\\icon.png';

describe('app identity', () => {
  it('keeps the installed app on the installer id and a source run on its own', () => {
    expect(appUserModelId(true)).toBe(INSTALLED_APP_ID);
    expect(readFileSync('electron-builder.yml', 'utf8')).toContain(`appId: ${INSTALLED_APP_ID}`);
    expect(appUserModelId(false)).not.toBe(INSTALLED_APP_ID);
  });

  it('registers the product name and icon for a source run on Windows', async () => {
    const reg = vi.fn(async (_args: string[]): Promise<void> => undefined);
    await registerSourceRunIdentity({ isPackaged: false, platform: 'win32', iconPath: ICON }, reg);
    const written = reg.mock.calls.map(([args]) => [args[1], args[3], args[7]]);
    const key = `HKCU\\Software\\Classes\\AppUserModelId\\${appUserModelId(false)}`;
    expect(written).toEqual([[key, 'DisplayName', 'VidTSX Studio'], [key, 'IconUri', ICON]]);
  });

  it.each([
    ['the installed app', true, 'win32' as const],
    ['another system', false, 'darwin' as const],
  ])('writes nothing for %s', async (_name, isPackaged, platform) => {
    const reg = vi.fn();
    await registerSourceRunIdentity({ isPackaged, platform, iconPath: ICON }, reg);
    expect(reg).not.toHaveBeenCalled();
  });

  it('tells the caller when Windows refuses', async () => {
    const reg = vi.fn().mockRejectedValue(new Error('Access is denied.'));
    await expect(registerSourceRunIdentity({ isPackaged: false, platform: 'win32', iconPath: ICON }, reg)).rejects.toThrow('Access is denied.');
  });
});
