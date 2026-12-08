// T126: Settings > Outside access shows its loading state while the door's
// state is on its way, a plain load error when reading it fails, and Try again
// recovers. The main-process handler for door:state:get is swapped for one the
// test controls (held, then answered with a failure), then put back.
import { test, expect, type ElectronApplication } from '@playwright/test';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { launch, mainWindow, closeApp } from './helpers/app';

const CHANNEL = 'door:state:get';
const LOAD_ERROR = 'Could not read the outside access settings. See the log for details.';

/** Hold door:state:get until answered, answer the held call, or put the real handler back. */
async function stateHandler(app: ElectronApplication, mode: 'hold' | 'fail-held' | 'restore'): Promise<void> {
  await app.evaluate(({ ipcMain }, { channel, mode, error }) => {
    const g = globalThis as unknown as { __doorStateOrig?: (...a: unknown[]) => unknown; __doorStateRelease?: (v: unknown) => void };
    const handlers = (ipcMain as unknown as { _invokeHandlers: Map<string, (...a: unknown[]) => unknown> })._invokeHandlers;
    g.__doorStateOrig ??= handlers.get(channel);
    if (mode === 'fail-held') {
      g.__doorStateRelease?.({ success: false, error });
      return;
    }
    ipcMain.removeHandler(channel);
    if (mode === 'restore') ipcMain.handle(channel, g.__doorStateOrig as never);
    else ipcMain.handle(channel, () => new Promise((resolve) => { g.__doorStateRelease = resolve; }));
  }, { channel: CHANNEL, mode, error: LOAD_ERROR });
}

test('Outside access shows loading, then a plain load error, and Try again recovers', async () => {
  const profile = mkdtempSync(join(tmpdir(), 'vidtsx-door-states-'));
  const app = await launch(profile);
  try {
    const page = await mainWindow(app);
    await stateHandler(app, 'hold');
    await page.getByTitle('Settings').filter({ visible: true }).first().click();

    const loading = page.locator('[data-outside-access="loading"]').filter({ visible: true });
    await expect(loading).toBeVisible({ timeout: 15_000 });
    await expect(loading).toHaveText('Loading outside access…');

    await stateHandler(app, 'fail-held');
    const failed = page.locator('[data-outside-access="error"]').filter({ visible: true });
    await expect(failed).toBeVisible();
    await expect(failed).toHaveAttribute('role', 'alert');
    await expect(failed).toContainText(LOAD_ERROR);
    await expect(failed).not.toContainText(/Error:|at .*\(/);

    await stateHandler(app, 'restore');
    await failed.getByRole('button', { name: 'Try again' }).click();
    await expect(page.locator('[data-outside-access="ready"]').filter({ visible: true })).toBeVisible({ timeout: 15_000 });
    await expect(page.locator('[data-outside-access="error"]').filter({ visible: true })).toHaveCount(0);
  } finally {
    await closeApp(app);
    rmSync(profile, { recursive: true, force: true });
  }
});
