// App test for jobs surviving a restart (T11). Starts the BUILT app on its own
// throwaway profile, kills it mid-render by its own PID (as a crash would) and
// relaunches it on the same profile:
// - a job cut off mid-render runs again from the start (restart count 1);
// - cut off a second time, the third launch shows it failed with "the app
//   closed twice during this render" and the next jobs start without a click;
// - quitting with two jobs waiting, both run after the relaunch, no click;
// - finished rows are still listed after a restart, Clear completed removes
//   them for good, and their output files stay on disk.
import { test, expect, type Page, type ElectronApplication } from '@playwright/test';
import { mkdtempSync, rmSync, writeFileSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { launch, mainWindow, closeApp, killApp, openQueue, row, listJobs, type QueueRow } from './helpers/app';

function composition(id: string, frames: number): string {
  return `import React from 'react';
import { AbsoluteFill, interpolate, useCurrentFrame } from 'remotion';
export const compositionConfig = { id: '${id}', width: 640, height: 360, fps: 30, durationInFrames: ${frames} };
const Shot: React.FC = () => {
  const frame = useCurrentFrame();
  const x = interpolate(frame, [0, ${frames - 1}], [0, 600]);
  return (
    <AbsoluteFill style={{ backgroundColor: '#231' }}>
      <div style={{ position: 'absolute', left: x, top: 40, width: 30, height: 30, background: '#e0a030' }} />
    </AbsoluteFill>
  );
};
export default Shot;
`;
}

/** Submit through the real IPC path with TSX Creator's fields. */
async function submit(page: Page, filePath: string, compositionId: string, outputPath: string): Promise<string> {
  const res = await page.evaluate(
    async ({ filePath, outputPath, compositionId }) => {
      const api = (window as unknown as { api: Record<string, (d?: unknown) => Promise<unknown>> }).api;
      return api.renderQueueSubmit({
        filePath,
        fileName: filePath.split(/[/\\]/).pop(),
        compositionId,
        codec: 'h264',
        width: 640,
        height: 360,
        fps: 30,
        crf: 28,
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

async function jobOf(page: Page, id: string): Promise<QueueRow | undefined> {
  return (await listJobs(page)).find((j) => j.id === id);
}

async function statusOf(page: Page, id: string): Promise<string> {
  return (await jobOf(page, id))?.status ?? 'missing';
}

test('jobs survive a crash and a quit, and a job the app closed on twice is failed', async () => {
  test.setTimeout(900_000);
  const profile = mkdtempSync(join(tmpdir(), 'vidtsx-restart-'));
  const long = join(profile, 'restart-long.tsx');
  const short = join(profile, 'restart-short.tsx');
  writeFileSync(long, composition('restart-long', 9000), 'utf8');
  writeFileSync(short, composition('restart-short', 45), 'utf8');
  const out = (n: string) => join(profile, `${n}.mp4`);

  let app: ElectronApplication = await launch(profile);
  try {
    // Launch 1: A (long), B, C queued; kill mid-render once A has real progress.
    let page = await mainWindow(app);
    const a = await submit(page, long, 'restart-long', out('a'));
    const b = await submit(page, short, 'restart-short', out('b'));
    const c = await submit(page, short, 'restart-short', out('c'));
    await expect.poll(async () => (await jobOf(page, a))?.progress ?? 0, { timeout: 180_000 }).toBeGreaterThanOrEqual(15);
    expect(await statusOf(page, b)).toBe('queued');
    await killApp(app);

    // Launch 2: A runs again from the start (restart 1); B and C still wait.
    // (Its start time is from this launch: the engine renders it from frame 0.)
    const relaunchedAt = Date.now();
    app = await launch(profile);
    page = await mainWindow(app);
    await expect.poll(() => statusOf(page, a), { timeout: 60_000 }).toBe('rendering');
    const rerun = await jobOf(page, a);
    expect(rerun?.restarts).toBe(1);
    expect(rerun?.startedAt ?? 0).toBeGreaterThanOrEqual(relaunchedAt);
    expect(rerun?.error).toBeUndefined();
    expect(await statusOf(page, b)).toBe('queued');
    expect(await statusOf(page, c)).toBe('queued');
    await killApp(app);

    // Launch 3: A is failed with the plain reason; B then C run without a click.
    app = await launch(profile);
    page = await mainWindow(app);
    const failed = await jobOf(page, a);
    expect(failed?.status).toBe('error');
    expect(failed?.error).toMatch(/app closed twice during this render/i);
    await expect.poll(() => statusOf(page, b), { timeout: 240_000 }).toBe('done');
    await expect.poll(() => statusOf(page, c), { timeout: 240_000 }).toBe('done');
    await openQueue(page);
    await expect(row(page, a)).toHaveAttribute('data-render-status', 'error', { timeout: 15_000 });
    await row(page, a).getByRole('button', { name: 'Details', exact: true }).click();
    await expect(row(page, a)).toContainText(/app closed twice during this render/i);

    // Then D (long) renders with E and F waiting, and the app quits normally.
    const d = await submit(page, long, 'restart-long', out('d'));
    const e = await submit(page, short, 'restart-short', out('e'));
    const f = await submit(page, short, 'restart-short', out('f'));
    await expect.poll(() => statusOf(page, d), { timeout: 60_000 }).toBe('rendering');
    expect(await statusOf(page, e)).toBe('queued');
    expect(await statusOf(page, f)).toBe('queued');
    await closeApp(app);

    // Launch 4: D, E and F all run without a click; finished rows are still listed.
    app = await launch(profile);
    page = await mainWindow(app);
    for (const id of [d, e, f]) await expect.poll(() => statusOf(page, id), { timeout: 400_000 }).toBe('done');
    for (const id of [a, b, c]) expect(await jobOf(page, id)).toBeDefined();
    // A normal quit mid-render is not a crash: D was put back without counting a close (T98).
    expect((await jobOf(page, d))?.restarts ?? 0).toBe(0);
    await openQueue(page);
    for (const id of [b, c, d, e, f]) await expect(row(page, id)).toHaveAttribute('data-render-status', 'done', { timeout: 15_000 });

    // Clear completed removes the finished rows and leaves every output file on disk.
    await page.getByRole('button', { name: 'Clear completed' }).filter({ visible: true }).click();
    for (const id of [a, b, c, d, e, f]) await expect(row(page, id)).toHaveCount(0, { timeout: 15_000 });
    expect(await listJobs(page)).toHaveLength(0);
    for (const n of ['b', 'c', 'd', 'e', 'f']) expect(existsSync(out(n)), `${n}.mp4 kept`).toBe(true);
    await closeApp(app);

    // Launch 5: the cleared rows stay gone.
    app = await launch(profile);
    page = await mainWindow(app);
    expect(await listJobs(page)).toHaveLength(0);
    await openQueue(page);
    await expect(page.locator('[data-queue-state="empty"]').filter({ visible: true })).toBeVisible({ timeout: 15_000 });
    for (const n of ['b', 'c', 'd', 'e', 'f']) expect(existsSync(out(n))).toBe(true);
  } finally {
    await closeApp(app);
    await killApp(app);
    rmSync(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 500 });
  }
});
