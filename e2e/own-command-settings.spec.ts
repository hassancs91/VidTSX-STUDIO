// T36: Settings > Outside access > own commands. Off with an empty folder
// list by default; loading and a plain load error (own-commands:get held,
// then failed) with Try again; a folder added (the picker's stand-in) and
// removed; the switch turned on by keyboard. Starts the BUILT app on its own
// throwaway profile.
import { test, expect, type ElectronApplication } from '@playwright/test';
import { mkdirSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { launch, mainWindow, closeApp, callApi } from './helpers/app';

const CHANNEL = 'own-commands:get';
const LOAD_ERROR = 'Could not read the command settings.';

async function getHandler(app: ElectronApplication, mode: 'hold' | 'fail-held' | 'restore'): Promise<void> {
  await app.evaluate(({ ipcMain }, { channel, mode, error }) => {
    const g = globalThis as unknown as { __ownOrig?: (...a: unknown[]) => unknown; __ownRelease?: (v: unknown) => void };
    const handlers = (ipcMain as unknown as { _invokeHandlers: Map<string, (...a: unknown[]) => unknown> })._invokeHandlers;
    g.__ownOrig ??= handlers.get(channel);
    if (mode === 'fail-held') {
      g.__ownRelease?.({ success: false, error });
      return;
    }
    ipcMain.removeHandler(channel);
    if (mode === 'restore') ipcMain.handle(channel, g.__ownOrig as never);
    else ipcMain.handle(channel, () => new Promise((resolve) => { g.__ownRelease = resolve; }));
  }, { channel: CHANNEL, mode, error: LOAD_ERROR });
}

test('own-command settings: states, folders and the switch', async () => {
  const profile = mkdtempSync(join(tmpdir(), 'vidtsx-own-settings-'));
  const folder = join(profile, 'project');
  mkdirSync(folder);
  const app = await launch(profile, { VIDTSX_FOLDER_PICK: folder });
  try {
    const page = await mainWindow(app);
    expect(await callApi(page, 'ownCommandsGet')).toEqual({ success: true, state: { enabled: false, folders: [], approvals: [] } });

    await getHandler(app, 'hold');
    await page.getByTitle('Settings').filter({ visible: true }).first().click();
    const loading = page.locator('[data-own-commands="loading"]').filter({ visible: true });
    await expect(loading).toBeVisible({ timeout: 15_000 });
    await getHandler(app, 'fail-held');
    const failed = page.locator('[data-own-commands="error"]').filter({ visible: true });
    await expect(failed).toHaveAttribute('role', 'alert');
    await expect(failed).toContainText(LOAD_ERROR);
    await getHandler(app, 'restore');
    await failed.getByRole('button', { name: 'Try again' }).click();

    const ready = page.locator('[data-own-commands="ready"]').filter({ visible: true });
    await expect(ready).toBeVisible({ timeout: 15_000 });
    await expect(ready.locator('[data-own-commands-empty]')).toBeVisible();
    const toggle = ready.getByLabel("Let them run a project's own render command");
    await expect(toggle).not.toBeChecked();

    await ready.locator('[data-own-commands-add]').click();
    await expect(ready.locator('[data-own-commands-folder]')).toHaveText(new RegExp(`${folder.replace(/\\/g, '\\\\')}`));
    await toggle.focus();
    await page.keyboard.press('Space');
    await expect(toggle).toBeChecked();
    expect(await callApi(page, 'ownCommandsGet')).toEqual({ success: true, state: { enabled: true, folders: [folder], approvals: [] } });

    // Bad values are refused in main and nothing is saved.
    const bad = await callApi<{ success: boolean; error?: string }>(page, 'ownCommandsSet', { folders: ['relative\\dir'] });
    expect(bad.success).toBe(false);
    expect(bad.error).toBe('Each folder must be a full path on a drive of this computer.');
    expect((await callApi<{ success: boolean }>(page, 'ownCommandsSet', { enabled: 'yes' })).success).toBe(false);

    await ready.getByRole('button', { name: `Remove ${folder}` }).click();
    await expect(ready.locator('[data-own-commands-empty]')).toBeVisible();
  } finally {
    await closeApp(app);
    rmSync(profile, { recursive: true, force: true });
  }
});
