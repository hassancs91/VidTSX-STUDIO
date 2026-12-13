// App test for the library folder setting (docs/studio/LIBRARY_FOLDER_DESIGN.md),
// in the BUILT app on its own throwaway profile and folders: the library is
// copied, the app restarts, and it then works from the new folder with the old
// one untouched; a chosen folder that is gone is reported and never made again.
import { test, expect, type ElectronApplication, type Page } from '@playwright/test';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { launch, mainWindow, closeApp, killApp, callApi } from './helpers/app';
import { seriousViolations } from './helpers/a11y';

const SHOTS = process.env.VIDTSX_LIBRARY_FOLDER_SHOTS;
const FILES = ['hill.svg', 'lake.svg', 'logos/mark.svg'];

interface FolderState {
  root: string;
  isDefault: boolean;
  missing: boolean;
  change: { status: string } | null;
}
const stateOf = async (page: Page) => (await callApi<{ state: FolderState }>(page, 'libraryFolderState')).state;
const dialog = (page: Page, id: string) => page.locator(`[data-library-folder-dialog="${id}"]`);

async function shot(page: Page, name: string): Promise<void> {
  if (SHOTS) await page.screenshot({ path: join(SHOTS, `${name}.png`) });
}

async function scan(page: Page, within: string): Promise<void> {
  expect(await seriousViolations(page, within)).toEqual([]);
}

async function open(profile: string): Promise<{ app: ElectronApplication; page: Page }> {
  const app = await launch(profile);
  const page = await mainWindow(app);
  await app.evaluate(({ BrowserWindow }) => {
    const win = BrowserWindow.getAllWindows().find((w) => w.webContents.getURL().includes('renderer/index.html'));
    win?.unmaximize();
    win?.setContentSize(1440, 900);
  });
  return { app, page };
}

const rowOf = (page: Page) => page.locator('[data-library-folder-row]');
const openSettings = (page: Page) => page.getByTitle('Settings').filter({ visible: true }).first().click();

function seedLibrary(root: string): void {
  FILES.forEach((rel, i) => {
    mkdirSync(join(root, rel, '..'), { recursive: true });
    writeFileSync(join(root, rel), `<svg xmlns="http://www.w3.org/2000/svg" width="640" height="360"><rect width="640" height="360" fill="${['#3b7a57', '#2f6f9f', '#b5651d'][i]}"/></svg>`);
  });
}

async function inTemp(name: string, body: (profile: string, dir: string) => Promise<void>): Promise<void> {
  const dir = mkdtempSync(join(tmpdir(), `vidtsx-library-folder-${name}-`));
  const profile = join(dir, 'profile');
  mkdirSync(profile);
  try {
    await body(profile, dir);
  } finally {
    for (const pid of mainPids(profile)) execFileSync('taskkill', ['/PID', String(pid), '/T', '/F'], { stdio: 'ignore' });
    rmSync(dir, { recursive: true, force: true, maxRetries: 10, retryDelay: 500 });
  }
}

/** The main processes of the app running on this test's own profile. */
function mainPids(profile: string): number[] {
  const script = "Get-CimInstance Win32_Process -Filter \"Name='electron.exe'\" | Where-Object { $_.CommandLine -and $_.CommandLine.Contains($env:PROFILE_DIR) -and -not $_.CommandLine.Contains('--type=') } | ForEach-Object { $_.ProcessId }";
  const out = execFileSync('powershell', ['-NoProfile', '-Command', script], { env: { ...process.env, PROFILE_DIR: profile }, encoding: 'utf8' });
  return out.split(/\s+/).filter(Boolean).map(Number);
}

/** Settings > Library folder > Change, a new folder typed by keyboard, created, and the copy run to its end. */
async function copyTo(page: Page, target: string): Promise<void> {
  await openSettings(page);
  await page.getByRole('button', { name: 'Change', exact: true }).click();
  const choose = dialog(page, 'choose');
  await expect(choose.getByLabel('Folder', { exact: true })).toBeFocused();
  await page.keyboard.type(target);
  await choose.getByRole('button', { name: 'Create folder' }).click();
  await expect(choose.getByText('Your library will be copied to')).toBeVisible();
  await shot(page, '2-before-the-copy');
  await scan(page, '[data-library-folder-dialog]');
  await choose.getByRole('button', { name: 'Copy my library here' }).click();
  await expect(dialog(page, 'ready')).toBeVisible({ timeout: 60_000 });
}

test('the library moves to a new folder and the old one stays as it was', async () => {
  await inTemp('move', async (profile, dir) => {
    const target = join(dir, 'My library');
    seedLibrary(join(profile, 'assets'));
    let { app, page } = await open(profile);
    try {
      const old = (await stateOf(page)).root;
      expect(old).toBe(join(profile, 'assets'));
      await openSettings(page);
      await expect(rowOf(page).locator('[data-library-folder-path]')).toHaveText(old);
      await rowOf(page).scrollIntoViewIfNeeded();
      await shot(page, '1-settings-before');
      await scan(page, '[data-library-folder-row]');
      // Escape closes the dialog on top, not Settings under it, and gives the focus back.
      const change = page.getByRole('button', { name: 'Change', exact: true });
      await change.click();
      await page.keyboard.press('Escape');
      await expect(dialog(page, 'choose')).toHaveCount(0);
      await expect(change).toBeFocused();
      await page.keyboard.press('Escape');
      await expect(rowOf(page)).toHaveCount(0);

      await copyTo(page, target);
      await expect(dialog(page, 'ready').getByRole('button', { name: 'Restart now' })).toBeFocused();
      await shot(page, '3-copied');
      await scan(page, '[data-library-folder-dialog]');
      expect(readdirSync(target)).toEqual([]);
      await dialog(page, 'ready').getByRole('button', { name: 'Later' }).click();
      await expect(page.locator('[data-library-folder-change]')).toContainText('when it restarts');
      await closeApp(app);
      await killApp(app);

      ({ app, page } = await open(profile));
      await expect(page.getByText(`Your library is now in ${target}.`)).toBeVisible();
      expect(await stateOf(page)).toMatchObject({ root: target, isDefault: false, missing: false, change: null });
      for (const rel of FILES) expect(readFileSync(join(target, rel), 'utf8')).toBe(readFileSync(join(old, rel), 'utf8'));
      expect(readdirSync(dir).sort()).toEqual(['My library', 'profile']);

      // New things go to the new folder only.
      const brand = await callApi<{ success: boolean; error?: string }>(page, 'libraryBrandSave', { input: {
        name: 'Acme', fonts: { display: 'Inter', body: 'Inter' },
        palette: { primary: '#111111', secondary: '#222222', background: '#333333', text: '#ffffff', accent: '#ff0000' },
      } });
      expect(brand.success, brand.error).toBe(true);
      expect(existsSync(join(target, 'brands', 'acme'))).toBe(true);
      expect(existsSync(join(old, 'brands', 'acme'))).toBe(false);
      await openSettings(page);
      await rowOf(page).scrollIntoViewIfNeeded();
      await expect(page.getByRole('button', { name: 'Use default' })).toBeVisible();
      await shot(page, '4-settings-after');
      await page.keyboard.press('Escape');
      await page.getByRole('button', { name: 'Assets', exact: true }).first().click();
      await expect(page.getByText('hill.svg').first()).toBeVisible({ timeout: 30_000 });
      // The picture itself is shown from the new folder, not only its name.
      const picture = page.locator('img[alt="hill.svg"]').first();
      await expect.poll(() => picture.evaluate((img: HTMLImageElement) => img.naturalWidth), { timeout: 15_000 }).toBeGreaterThan(0);
      await shot(page, '5-assets-after');
    } finally {
      await closeApp(app);
      await killApp(app);
    }
  });
});

test('Restart now closes the app and opens it again on the new folder', async () => {
  await inTemp('restart', async (profile, dir) => {
    const target = join(dir, 'library');
    seedLibrary(join(profile, 'assets'));
    const { app, page } = await open(profile);
    const first = app.process();
    try {
      await copyTo(page, target);
      await dialog(page, 'ready').getByRole('button', { name: 'Restart now' }).click();
      await expect.poll(() => first.exitCode !== null, { timeout: 60_000 }).toBe(true);
      await expect.poll(() => mainPids(profile).filter((pid) => pid !== first.pid).length, { timeout: 60_000 }).toBe(1);
      await expect.poll(() => existsSync(join(target, FILES[0])), { timeout: 60_000 }).toBe(true);
    } finally {
      await killApp(app);
    }
  });
});

test('a missing library folder is reported, never made again, and found when it is back', async () => {
  await inTemp('missing', async (profile, dir) => {
    const target = join(dir, 'usb library');
    const away = join(dir, 'away');
    seedLibrary(target);
    let { app, page } = await open(profile);
    try {
      const set = await callApi<{ success: boolean; error?: string }>(page, 'libraryFolderSwitch', { path: target, mode: 'use' });
      expect(set.success, set.error).toBe(true);
      await closeApp(app);
      await killApp(app);
      ({ app, page } = await open(profile));
      expect((await stateOf(page)).root).toBe(target);
      await closeApp(app);
      await killApp(app);

      renameSync(target, away);
      ({ app, page } = await open(profile));
      const missing = dialog(page, 'missing');
      await expect(missing).toContainText(`${target} is not available`);
      await shot(page, '6-missing-folder');
      await scan(page, '[data-library-folder-dialog]');
      await missing.getByRole('button', { name: 'Try again' }).click();
      await expect(missing).toBeVisible();
      await missing.getByRole('button', { name: 'Close' }).click();
      await expect(missing).toHaveCount(0);

      const brand = await callApi<{ success: boolean; error?: string }>(page, 'libraryBrandSave', { input: {
        name: 'Acme', fonts: { display: 'Inter', body: 'Inter' },
        palette: { primary: '#111111', secondary: '#222222', background: '#333333', text: '#ffffff', accent: '#ff0000' },
      } });
      expect(brand.success).toBe(false);
      await page.getByRole('button', { name: 'Assets', exact: true }).first().click();
      const panel = page.locator('[data-library-missing]');
      await expect(panel).toBeVisible();
      await shot(page, '7-assets-missing');
      await scan(page, '[data-library-missing]');
      expect(existsSync(target)).toBe(false);
      expect(existsSync(join(profile, 'assets', 'brands', 'acme'))).toBe(false);

      renameSync(away, target);
      await panel.getByRole('button', { name: 'Try again' }).click();
      await expect(page.getByText('hill.svg').first()).toBeVisible({ timeout: 30_000 });
    } finally {
      await closeApp(app);
      await killApp(app);
    }
  });
});
