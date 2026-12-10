// App test for Start with Windows (T25) in the BUILT dev app, on its own
// throwaway profile. A development copy saves the settings but registers
// nothing with Windows (checked in the registry). A start by Windows is
// simulated with the argument Windows would pass; registering the installed
// app and a real sign-in are checked on the packaged build (see the task).
import { test, expect, _electron as electron, type ElectronApplication, type Page } from '@playwright/test';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { mainWindow, closeApp, callApi, ROOT } from './helpers/app';

const AUTOSTART = '--vidtsx-autostart';

function start(profile: string, extra: string[] = []): Promise<ElectronApplication> {
  const env: Record<string, string> = {};
  for (const [k, v] of Object.entries(process.env)) if (v !== undefined) env[k] = v;
  delete env.ELECTRON_RUN_AS_NODE;
  delete env.ELECTRON_RENDERER_URL;
  env.VIDTSX_E2E_TRAY = '1';
  return electron.launch({ args: [ROOT, `--user-data-dir=${profile}`, ...extra], cwd: ROOT, env, timeout: 90_000 });
}

const windowVisible = (app: ElectronApplication) =>
  app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows().find((w) => w.webContents.getURL().includes('renderer/index.html'))?.isVisible() ?? null);
const trayModel = (app: ElectronApplication) =>
  app.evaluate(() => (globalThis as unknown as { __vidtsxTray: { model(): unknown } }).__vidtsxTray.model());
const trayAct = (app: ElectronApplication, action: string) =>
  app.evaluate((_e, a) => (globalThis as unknown as { __vidtsxTray: { act(a: string): void } }).__vidtsxTray.act(a), action);

/** The current user's start-up entries (HKCU Run). */
function runEntries(): string {
  try {
    return execFileSync('reg', ['query', 'HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Run'], { encoding: 'utf8' });
  } catch {
    return '';
  }
}

async function shown(app: ElectronApplication): Promise<Page> {
  const page = await mainWindow(app);
  await expect.poll(() => windowVisible(app), { timeout: 30_000 }).toBe(true);
  return page;
}

test('Start with Windows: dev copy registers nothing and says so; a start by Windows stays in the tray; a user start shows the window', async () => {
  test.setTimeout(400_000);
  const profile = mkdtempSync(join(tmpdir(), 'vidtsx-autostart-'));
  const before = runEntries();
  let app = await start(profile);
  try {
    let page = await shown(app);
    await page.getByTitle('Settings').filter({ visible: true }).first().click();
    const withWindows = page.getByLabel('Start with Windows');
    const minimized = page.getByLabel('Start minimized');
    await expect(withWindows).not.toBeChecked();
    await expect(minimized).toBeDisabled();
    await expect(page.locator('[data-background-dev-note]')).toContainText('does not register with Windows');

    // Keyboard only: Space on each checkbox.
    await withWindows.focus();
    await page.keyboard.press('Space');
    await expect(withWindows).toBeChecked();
    await expect(minimized).toBeEnabled();
    await minimized.focus();
    await page.keyboard.press('Space');
    await expect(minimized).toBeChecked();
    const saved = await callApi<{ success: boolean; settings: Record<string, boolean>; canStartWithWindows: boolean }>(page, 'backgroundSettingsGet');
    expect(saved.settings).toMatchObject({ startWithWindows: true, startMinimized: true, closeToTray: false });
    expect(saved.canStartWithWindows).toBe(false);
    // Nothing was registered with Windows.
    expect(runEntries()).toBe(before);

    // Start by Windows: no window, the tray icon is there; Open from the tray shows it.
    await closeApp(app);
    app = await start(profile, [AUTOSTART]);
    page = await mainWindow(app);
    await expect.poll(() => trayModel(app)).not.toBeNull();
    await page.waitForTimeout(5_000);
    expect(await windowVisible(app)).toBe(false);
    expect(app.windows().some((w) => w.url().startsWith('data:'))).toBe(false);
    await trayAct(app, 'open');
    await expect.poll(() => windowVisible(app)).toBe(true);

    // A start by the user (no argument) always shows the window.
    await closeApp(app);
    app = await start(profile);
    page = await shown(app);

    // With Start minimized off, even a start by Windows shows the window.
    const off = await callApi<{ success: boolean }>(page, 'backgroundSettingsSet', { startMinimized: false });
    expect(off.success).toBe(true);
    await closeApp(app);
    app = await start(profile, [AUTOSTART]);
    await shown(app);

    // Turning Start minimized on while Start with Windows is off is refused, and not saved.
    page = await mainWindow(app);
    expect((await callApi<{ success: boolean }>(page, 'backgroundSettingsSet', { startWithWindows: false })).success).toBe(true);
    const refused = await callApi<{ success: boolean; error?: string }>(page, 'backgroundSettingsSet', { startMinimized: true });
    expect(refused).toEqual({ success: false, error: 'Turn on Start with Windows first: Start minimized only applies to that start.', canStartWithWindows: false });
    expect(runEntries()).toBe(before);
  } finally {
    await closeApp(app).catch(() => undefined);
    rmSync(profile, { recursive: true, force: true });
  }
});
