// Shared plumbing for the app tests: start the BUILT app on its own throwaway
// profile (never a copy that is already running), wait for its main window,
// close it, and call the preload API the way the screens do.
import { expect, _electron as electron, type ElectronApplication, type Page } from '@playwright/test';
import { join, resolve } from 'node:path';
import { execFileSync } from 'node:child_process';
import { mkdirSync, readdirSync, writeFileSync } from 'node:fs';

export const ROOT = resolve(__dirname, '..', '..');

function launchEnv(extra: Record<string, string> = {}): Record<string, string> {
  const env: Record<string, string> = {};
  for (const [k, v] of Object.entries(process.env)) if (v !== undefined) env[k] = v;
  delete env.ELECTRON_RUN_AS_NODE;
  delete env.ELECTRON_RENDERER_URL;
  // Quitting with a render running asks first (T26); a test that does not
  // test that question answers "Quit anyway" without a dialog, as before.
  return { ...env, VIDTSX_E2E_QUIT_ANSWER: 'quit', ...extra };
}

/**
 * A fresh profile keeps its Studio projects inside itself. Without this the app
 * opens on the default folder in Videos, which holds the developer's own
 * projects. The app imports settings.json once, on its first start.
 */
function ownProjectsFolder(profile: string): void {
  mkdirSync(profile, { recursive: true });
  if (readdirSync(profile).some((name) => name === 'settings.json' || name.endsWith('.db'))) return;
  writeFileSync(join(profile, 'settings.json'), JSON.stringify({ studioProjectsRoot: join(profile, 'studio') }), 'utf8');
}

export async function launch(profile: string, env: Record<string, string> = {}): Promise<ElectronApplication> {
  ownProjectsFolder(profile);
  return electron.launch({
    // The app FOLDER, as `electron .` runs it: app.getAppPath() is then the
    // repo, so a Studio export's bundle resolves `@shared/...` from src/
    // (given the built main file instead, the app path is out/main).
    args: [ROOT, `--user-data-dir=${profile}`],
    cwd: ROOT,
    env: launchEnv(env),
    timeout: 90_000,
  });
}

export async function mainWindow(app: ElectronApplication): Promise<Page> {
  const deadline = Date.now() + 90_000;
  while (Date.now() < deadline) {
    const win = app.windows().find((w) => w.url().includes('renderer/index.html'));
    if (win) {
      await expect(win.locator('#loading-screen')).toHaveCount(0, { timeout: 60_000 });
      await declineCrashReports(win);
      return win;
    }
    await app.waitForEvent('window', { timeout: 5_000 }).catch(() => undefined);
  }
  throw new Error('The main window never opened');
}

/**
 * Answer the first-launch crash-reports prompt "Not now", as a user who
 * declines would. It opens only in a build with a crash-report address
 * (VITE_SENTRY_DSN in .env), on a fresh profile, and sits over the bottom
 * right of the window, where it took the clicks of the tests that work there.
 * A build without the address never shows it: nothing to do.
 */
async function declineCrashReports(page: Page): Promise<void> {
  const settings = await callApi<{
    crashReportingAvailable?: boolean;
    crashReportingPrompted?: boolean;
    crashReportingEnabled?: boolean;
  }>(page, 'settingsGet');
  if (!settings.crashReportingAvailable || settings.crashReportingPrompted || settings.crashReportingEnabled) return;
  const prompt = page.getByTestId('crash-reporting-prompt');
  await prompt.getByRole('button', { name: 'Not now' }).click({ timeout: 30_000 });
  await expect(prompt).toHaveCount(0);
}

export async function closeApp(app: ElectronApplication): Promise<void> {
  const closed = await Promise.race([
    app.close().then(() => true, () => false),
    new Promise<false>((r) => setTimeout(() => r(false), 20_000)),
  ]);
  if (!closed) app.process().kill();
}

/** Only visible elements: every visited screen stays mounted, hidden. */
export async function openQueue(page: Page): Promise<void> {
  // The button's name carries the waiting-job badge ("2 Queue") while jobs are queued.
  await page.getByRole('button', { name: /^(\d+\s*)?Queue$/ }).filter({ visible: true }).first().click();
}

export const row = (page: Page, id: string) => page.locator(`[data-render-job="${id}"]`).filter({ visible: true });

/** Call one preload API function, as a screen would. */
export async function callApi<T>(page: Page, name: string, arg?: unknown): Promise<T> {
  return page.evaluate(
    async ({ name, arg }) => {
      const api = (window as unknown as { api: Record<string, (d?: unknown) => Promise<unknown>> }).api;
      return api[name](arg);
    },
    { name, arg },
  ) as Promise<T>;
}

export interface QueueRow {
  id: string;
  status: string;
  progress?: number;
  error?: string;
  outputPath?: string;
  exportEngine?: string;
  exportSource?: string;
  gpuBackend?: string;
  hardwareAcceleration?: string;
  encoderName?: string;
  reportPath?: string;
  restarts?: number;
  startedAt?: number;
}

export async function listJobs(page: Page): Promise<QueueRow[]> {
  const res = await callApi<{ jobs?: QueueRow[] }>(page, 'renderQueueList');
  return res.jobs ?? [];
}

/** Kill this test's app the hard way (as a crash would), by its own PID and
 *  its whole child tree. Never by image name: another copy may be running. */
export async function killApp(app: ElectronApplication): Promise<void> {
  let proc: ReturnType<ElectronApplication['process']>;
  try {
    proc = app.process();
  } catch {
    return; // Playwright already closed this app.
  }
  const pid = proc.pid;
  if (pid === undefined || proc.exitCode !== null) return;
  const exited = new Promise<void>((r) => proc.once('exit', () => r()));
  try {
    execFileSync('taskkill', ['/PID', String(pid), '/T', '/F'], { stdio: 'ignore' });
  } catch {
    // Already gone.
  }
  await Promise.race([exited, new Promise((r) => setTimeout(r, 10_000))]);
  // Let Windows release the profile's files (database, locks) before a relaunch.
  await new Promise((r) => setTimeout(r, 1_500));
}
