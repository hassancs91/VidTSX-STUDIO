// App test for the main-process render queue (T08). Starts the BUILT app on
// its own throwaway profile (never a copy that is already running), queues
// renders with exactly the fields TSX Creator's Render button sends, and checks
// the Queue screen: both renders finish, a reload mid-render picks the progress
// back up, a second window sees the same rows, a failing render shows its error
// and the next one starts, cancelling a finished job is refused in plain words,
// and the GPU/encoder settings are still on the row after a restart.
import { test, expect, _electron as electron, type ElectronApplication, type Page } from '@playwright/test';
import { mkdtempSync, rmSync, writeFileSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

const ROOT = resolve(__dirname, '..');

// A tiny composition in TSX Creator's file format: compositionConfig + default export.
const TSX = `import React from 'react';
import { AbsoluteFill, interpolate, useCurrentFrame } from 'remotion';
export const compositionConfig = { id: 'queue-test', width: 1280, height: 720, fps: 30, durationInFrames: 1800 };
const Shot: React.FC = () => {
  const frame = useCurrentFrame();
  const x = interpolate(frame, [0, 1799], [0, 1200]);
  return (
    <AbsoluteFill style={{ backgroundColor: '#123' }}>
      <div style={{ position: 'absolute', left: x, top: 70, width: 40, height: 40, background: '#2f9e8f' }} />
    </AbsoluteFill>
  );
};
export default Shot;
`;

interface QueueRow {
  id: string;
  status: string;
  error?: string;
  gpuBackend?: string;
  hardwareAcceleration?: string;
  encoderName?: string;
  reportPath?: string;
}

function launchEnv(): Record<string, string> {
  const env: Record<string, string> = {};
  for (const [k, v] of Object.entries(process.env)) if (v !== undefined) env[k] = v;
  delete env.ELECTRON_RUN_AS_NODE;
  delete env.ELECTRON_RENDERER_URL;
  return env;
}

async function launch(profile: string): Promise<ElectronApplication> {
  return electron.launch({
    args: [join(ROOT, 'out', 'main', 'index.js'), `--user-data-dir=${profile}`],
    cwd: ROOT,
    env: launchEnv(),
    timeout: 90_000,
  });
}

async function mainWindow(app: ElectronApplication): Promise<Page> {
  const deadline = Date.now() + 90_000;
  while (Date.now() < deadline) {
    const win = app.windows().find((w) => w.url().includes('renderer/index.html'));
    if (win) {
      await expect(win.locator('#loading-screen')).toHaveCount(0, { timeout: 60_000 });
      return win;
    }
    await app.waitForEvent('window', { timeout: 5_000 }).catch(() => undefined);
  }
  throw new Error('The main window never opened');
}

async function closeApp(app: ElectronApplication): Promise<void> {
  const closed = await Promise.race([
    app.close().then(() => true, () => false),
    new Promise<false>((r) => setTimeout(() => r(false), 20_000)),
  ]);
  if (!closed) app.process().kill();
}

/** Only visible elements: every visited screen stays mounted, hidden. */
async function openQueue(page: Page): Promise<void> {
  // The button's name carries the waiting-job badge ("2 Queue") while jobs are queued.
  await page.getByRole('button', { name: /^(\d+\s*)?Queue$/ }).filter({ visible: true }).first().click();
}

const row = (page: Page, id: string) => page.locator(`[data-render-job="${id}"]`).filter({ visible: true });

/** Submit through the real IPC path with TSX Creator's fields (MotionPreviewPanel.handleRenderConfirm). */
async function submit(page: Page, filePath: string, outputPath: string, compositionId = 'queue-test'): Promise<string> {
  const res = await page.evaluate(
    async ({ filePath, outputPath, compositionId }) => {
      const api = (window as unknown as { api: Record<string, (d?: unknown) => Promise<unknown>> }).api;
      return api.renderQueueSubmit({
        filePath,
        fileName: filePath.split(/[/\\]/).pop(),
        compositionId,
        codec: 'h264',
        width: 1280,
        height: 720,
        fps: 30,
        crf: 23,
        muted: true,
        scale: 1,
        everyNthFrame: 1,
        numberOfGifLoops: null,
        transparent: false,
        cpuUsage: null,
        gpuBackend: 'swangle',
        hardwareAcceleration: 'disable',
        outputPath,
      }) as Promise<{ success: boolean; job?: { id: string }; error?: string }>;
    },
    { filePath, outputPath, compositionId },
  );
  expect(res.success, res.error).toBe(true);
  return (res as { job: { id: string } }).job.id;
}

async function listJobs(page: Page): Promise<QueueRow[]> {
  return page.evaluate(async () => {
    const api = (window as unknown as { api: Record<string, () => Promise<{ jobs?: unknown[] }>> }).api;
    const res = await api.renderQueueList();
    return (res.jobs ?? []) as QueueRow[];
  });
}

async function progressOf(page: Page, id: string): Promise<number> {
  const job = (await listJobs(page)).find((j) => j.id === id) as (QueueRow & { progress?: number }) | undefined;
  return job?.status === 'done' ? 101 : (job?.progress ?? 0);
}

test('renders run from the main-process queue and every window sees them', async () => {
  test.setTimeout(600_000);
  const profile = mkdtempSync(join(tmpdir(), 'vidtsx-queue-'));
  const tsx = join(profile, 'queue-test.tsx');
  writeFileSync(tsx, TSX, 'utf8');
  const out = (n: string) => join(profile, `${n}.mp4`);

  let app = await launch(profile);
  try {
    let page = await mainWindow(app);
    await openQueue(page);

    // Two renders plus one that fails (unknown composition id) in between.
    const first = await submit(page, tsx, out('first'));
    const bad = await submit(page, tsx, out('bad'), 'no-such-composition');
    const second = await submit(page, tsx, out('second'));
    // Ids are random UUIDs, not counting numbers.
    for (const id of [first, bad, second]) expect(id).toMatch(/^[0-9a-f-]{36}$/);

    // The rows appear from main's push event, without a reload.
    await expect(row(page, first)).toBeVisible({ timeout: 15_000 });
    await expect(row(page, second)).toHaveAttribute('data-render-status', 'queued');

    // Reload the window while the first job renders; main keeps the job going.
    await expect(row(page, first)).toHaveAttribute('data-render-status', 'rendering', { timeout: 60_000 });
    await page.reload();
    await expect(page.locator('#loading-screen')).toHaveCount(0, { timeout: 60_000 });
    await openQueue(page);
    await expect(row(page, first)).toBeVisible({ timeout: 15_000 });
    // Still rendering after the reload, and the progress keeps climbing.
    await expect(row(page, first)).toHaveAttribute('data-render-status', 'rendering');
    const p1 = await progressOf(page, first);
    await expect.poll(() => progressOf(page, first), { timeout: 60_000 }).toBeGreaterThan(p1);

    // A second window shows the same rows and follows the same changes.
    // Same web preferences as app-main.ts's window (Electron does not report the preload path back).
    await app.evaluate(({ BrowserWindow }, preload) => {
      const main = BrowserWindow.getAllWindows().find((w) => w.webContents.getURL().includes('renderer/index.html'));
      if (!main) throw new Error('no main window');
      const extra = new BrowserWindow({
        width: 1280,
        height: 800,
        webPreferences: { preload, contextIsolation: true, nodeIntegration: false, webSecurity: false, webviewTag: true },
      });
      void extra.loadURL(main.webContents.getURL());
    }, join(ROOT, 'out', 'preload', 'preload.js'));
    const deadline = Date.now() + 30_000;
    let other: Page | undefined;
    while (!other && Date.now() < deadline) {
      other = app.windows().filter((w) => w.url().includes('renderer/index.html')).find((w) => w !== page);
      if (!other) await app.waitForEvent('window', { timeout: 5_000 }).catch(() => undefined);
    }
    if (!other) throw new Error('The second window never opened');
    await expect(other.locator('#loading-screen')).toHaveCount(0, { timeout: 60_000 });
    await openQueue(other);

    // Both finish; the failing one shows its error and does not stop the next.
    for (const p of [page, other]) {
      await expect(row(p, first)).toHaveAttribute('data-render-status', 'done', { timeout: 240_000 });
      await expect(row(p, bad)).toHaveAttribute('data-render-status', 'error', { timeout: 240_000 });
      await expect(row(p, second)).toHaveAttribute('data-render-status', 'done', { timeout: 240_000 });
    }
    expect(existsSync(out('first'))).toBe(true);
    expect(existsSync(out('second'))).toBe(true);
    await row(page, bad).getByRole('button', { name: 'Details', exact: true }).click();
    await expect(row(page, bad)).toContainText(/no-such-composition|composition/i);

    // Cancelling a finished job is refused in plain words.
    const refusal = await page.evaluate(async (id) => {
      const api = (window as unknown as { api: Record<string, (d: unknown) => Promise<{ success: boolean; error?: string }>> }).api;
      return api.renderQueueCancel({ id });
    }, first);
    expect(refusal).toEqual({ success: false, error: 'This render already finished, so there is nothing to cancel.' });

    // Retry the failed job from the Queue screen: it runs again (and fails again).
    await row(page, bad).getByRole('button', { name: 'Retry' }).click();
    await expect(row(other, bad)).toHaveAttribute('data-render-status', /queued|rendering/, { timeout: 15_000 });
    await expect(row(page, bad)).toHaveAttribute('data-render-status', 'error', { timeout: 120_000 });

    // Restart on the same profile: the rows and their GPU/encoder settings are still there.
    const before = (await listJobs(page)).find((j) => j.id === first);
    expect(before?.gpuBackend).toBe('swangle');
    expect(before?.hardwareAcceleration).toBe('disable');
    await closeApp(app);
    app = await launch(profile);
    page = await mainWindow(app);
    await openQueue(page);
    await expect(row(page, first)).toHaveAttribute('data-render-status', 'done', { timeout: 15_000 });
    const after = (await listJobs(page)).find((j) => j.id === first);
    expect(after?.gpuBackend).toBe('swangle');
    expect(after?.hardwareAcceleration).toBe('disable');
    expect(after?.encoderName).toBe(before?.encoderName);
    expect(after?.reportPath).toBe(before?.reportPath);
    await row(page, first).getByRole('button', { name: 'Show details' }).click();
    await expect(row(page, first)).toContainText('GPU backend');

    // Clear finished from the Queue screen empties it.
    await page.getByRole('button', { name: 'Clear completed' }).filter({ visible: true }).click();
    await expect(row(page, first)).toHaveCount(0, { timeout: 15_000 });
    await expect(page.locator('[data-queue-state="empty"]').filter({ visible: true })).toBeVisible();
  } finally {
    await closeApp(app);
    rmSync(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 500 });
  }
});
