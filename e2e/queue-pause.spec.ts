// App test for pausing the queue (T18). Starts the BUILT app on its own
// throwaway profile: one render runs with two waiting; Pause on the Queue
// screen lets it finish and starts nothing else; the app restarts still
// paused (the screen says so, a still is held too); Resume starts the next.
import { test, expect, type Page } from '@playwright/test';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { launch, mainWindow, closeApp, callApi, listJobs, openQueue, row } from './helpers/app';

const TSX = `import React from 'react';
import { AbsoluteFill, interpolate, useCurrentFrame } from 'remotion';
export const compositionConfig = { id: 'pause-test', width: 640, height: 360, fps: 30, durationInFrames: 240 };
const Shot: React.FC = () => {
  const x = interpolate(useCurrentFrame(), [0, 239], [0, 600]);
  return <AbsoluteFill style={{ backgroundColor: '#123' }}><div style={{ position: 'absolute', left: x, width: 30, height: 30, background: '#e0a030' }} /></AbsoluteFill>;
};
export default Shot;
`;

async function submit(page: Page, filePath: string, outputPath: string, still = false): Promise<string> {
  const res = await callApi<{ success: boolean; error?: string; job?: { id: string } }>(page, 'renderQueueSubmit', {
    filePath, fileName: 'pause-test.tsx', compositionId: 'pause-test', codec: 'h264', width: 640, height: 360, fps: 30,
    crf: 28, muted: true, scale: 1, everyNthFrame: 1, numberOfGifLoops: null, transparent: false, cpuUsage: null,
    gpuBackend: 'swangle', hardwareAcceleration: 'disable', outputPath, ...(still ? { kind: 'still', stillFrame: 5 } : {}),
  });
  expect(res.success, res.error).toBe(true);
  return (res.job as { id: string }).id;
}

test('pause the queue: the running render finishes, nothing starts, still paused after a restart, resume', async () => {
  test.setTimeout(400_000);
  const profile = mkdtempSync(join(tmpdir(), 'vidtsx-pause-'));
  const tsx = join(profile, 'pause-test.tsx');
  writeFileSync(tsx, TSX, 'utf8');
  let app = await launch(profile);
  try {
    let page = await mainWindow(app);
    const ids: string[] = [];
    for (const n of [1, 2, 3]) ids.push(await submit(page, tsx, join(profile, `out-${n}.mp4`)));
    const statuses = async (p: Page, list = ids) => {
      const jobs = await listJobs(p);
      return list.map((id) => jobs.find((j) => j.id === id)?.status);
    };
    await expect.poll(() => statuses(page), { timeout: 30_000 }).toEqual(['rendering', 'queued', 'queued']);

    await openQueue(page);
    await page.getByRole('button', { name: 'Pause queue' }).filter({ visible: true }).click();
    await expect(page.locator('[data-queue-paused]').filter({ visible: true })).toBeVisible();
    await expect(row(page, ids[1]).locator('[data-render-wait="paused"]')).toBeVisible();

    // The running render finishes; the next does not start.
    await expect.poll(() => statuses(page), { timeout: 180_000, intervals: [1_000] }).toEqual(['done', 'queued', 'queued']);
    await page.waitForTimeout(3_000);
    expect(await statuses(page)).toEqual(['done', 'queued', 'queued']);

    // Restart: still paused, and the screen says so. A still is held too.
    await closeApp(app);
    app = await launch(profile);
    page = await mainWindow(app);
    await openQueue(page);
    await expect(page.locator('[data-queue-paused]').filter({ visible: true })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Resume queue' }).filter({ visible: true })).toBeVisible();
    const still = await submit(page, tsx, join(profile, 'still.png'), true);
    await page.waitForTimeout(3_000);
    expect(await statuses(page, [...ids, still])).toEqual(['done', 'queued', 'queued', 'queued']);
    await expect(row(page, still).locator('[data-render-wait="paused"]')).toBeVisible();

    // Resume starts the next at once.
    await page.getByRole('button', { name: 'Resume queue' }).filter({ visible: true }).click();
    await expect.poll(async () => (await statuses(page, [ids[1]]))[0], { timeout: 10_000 }).toBe('rendering');
    await expect.poll(async () => (await statuses(page, [still]))[0], { timeout: 10_000 }).not.toBe('queued');
    await expect(page.locator('[data-queue-paused]').filter({ visible: true })).toHaveCount(0);
    for (const id of ids) await callApi(page, 'renderQueueCancel', { id });
  } finally {
    await closeApp(app);
    rmSync(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 500 });
  }
});
