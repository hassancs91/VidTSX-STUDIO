// Smoke test: starts the BUILT app (out/main/index.js) on its own throwaway
// profile and checks the main window renders the React app. It never attaches
// to a copy that is already running: the separate --user-data-dir gives this
// copy its own single-instance lock, settings and database.
import { test, expect, _electron as electron, type ElectronApplication, type Page } from '@playwright/test';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

const ROOT = resolve(__dirname, '..');

/** The real window, not the splash: it loads renderer/index.html. */
async function mainWindow(app: ElectronApplication): Promise<Page> {
  const deadline = Date.now() + 90_000;
  while (Date.now() < deadline) {
    const win = app.windows().find((w) => w.url().includes('renderer/index.html'));
    if (win) return win;
    await app.waitForEvent('window', { timeout: 5_000 }).catch(() => undefined);
  }
  throw new Error('The main window never opened');
}

async function closeApp(app: ElectronApplication): Promise<boolean> {
  try {
    await app.close();
    return true;
  } catch {
    return false;
  }
}

function wait(ms: number): Promise<false> {
  return new Promise((r) => setTimeout(() => r(false), ms));
}

test('the app starts and shows its main page', async () => {
  const profile = mkdtempSync(join(tmpdir(), 'vidtsx-smoke-'));
  const env: Record<string, string> = {};
  for (const [k, v] of Object.entries(process.env)) if (v !== undefined) env[k] = v;
  delete env.ELECTRON_RUN_AS_NODE; // inherited from Claude Code; boots Electron as bare Node
  delete env.ELECTRON_RENDERER_URL; // load the built renderer, never a dev server

  const app = await electron.launch({
    args: [join(ROOT, 'out', 'main', 'index.js'), `--user-data-dir=${profile}`],
    cwd: ROOT,
    env,
    timeout: 90_000,
  });
  try {
    test.info().annotations.push({ type: 'stage', description: 'launched' });
    const page = await mainWindow(app);
    test.info().annotations.push({ type: 'stage', description: 'main window open' });
    await expect(page).toHaveTitle('VidTSX Studio');
    // main.tsx removes the static loading screen once React mounts.
    await expect(page.locator('#loading-screen')).toHaveCount(0, { timeout: 60_000 });
    await expect(page.locator('#root > *').first()).toBeVisible({ timeout: 60_000 });
    // Built from `.env.example` only (scripts/check/smoke.mjs): no crash report
    // address, so no consent prompt over the tests and nothing can be sent.
    // The real `.env`'s address reached this build until 2026-12-11.
    const settings = await page.evaluate(async () => {
      const api = (window as unknown as { api: { settingsGet: () => Promise<{ crashReportingAvailable?: boolean }> } }).api;
      return api.settingsGet();
    });
    expect(settings.crashReportingAvailable).toBe(false);
  } finally {
    // A close that hangs must not hang the check: give it 20 s, then kill our own copy.
    const closed = await Promise.race([closeApp(app), wait(20_000)]);
    if (!closed) app.process().kill();
    rmSync(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 500 });
  }
});
