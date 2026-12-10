// App test for Start now (T19). Starts the BUILT app on its own throwaway
// profile, limit at 1: one render runs, three wait; Start now on the third
// waiting row runs it beside the first. Then on a paused queue, Start now on
// a waiting row still starts it, and the queue stays paused.
import { test, expect, type Page } from '@playwright/test';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { launch, mainWindow, closeApp, callApi, listJobs, openQueue, row } from './helpers/app';

const TSX = `import React from 'react';
import { AbsoluteFill, interpolate, useCurrentFrame } from 'remotion';
export const compositionConfig = { id: 'start-now-test', width: 640, height: 360, fps: 30, durationInFrames: 900 };
const Shot: React.FC = () => {
  const x = interpolate(useCurrentFrame(), [0, 899], [0, 600]);
  return <AbsoluteFill style={{ backgroundColor: '#213' }}><div style={{ position: 'absolute', left: x, width: 30, height: 30, background: '#30a0e0' }} /></AbsoluteFill>;
};
export default Shot;
`;

async function submit(page: Page, filePath: string, outputPath: string): Promise<string> {
  const res = await callApi<{ success: boolean; error?: string; job?: { id: string } }>(page, 'renderQueueSubmit', {
    filePath, fileName: 'start-now-test.tsx', compositionId: 'start-now-test', codec: 'h264', width: 640, height: 360, fps: 30,
    crf: 28, muted: true, scale: 1, everyNthFrame: 1, numberOfGifLoops: null, transparent: false, cpuUsage: null,
    gpuBackend: 'swangle', hardwareAcceleration: 'disable', outputPath,
  });
  expect(res.success, res.error).toBe(true);
  return (res.job as { id: string }).id;
}

test('Start now runs a waiting render beside the running one, also on a paused queue', async () => {
  test.setTimeout(300_000);
  const profile = mkdtempSync(join(tmpdir(), 'vidtsx-startnow-'));
  const tsx = join(profile, 'start-now-test.tsx');
  writeFileSync(tsx, TSX, 'utf8');
  const app = await launch(profile);
  try {
    const page = await mainWindow(app);
    const ids: string[] = [];
    for (const n of [1, 2, 3, 4]) ids.push(await submit(page, tsx, join(profile, `out-${n}.mp4`)));
    const statuses = async () => {
      const jobs = await listJobs(page);
      return ids.map((id) => jobs.find((j) => j.id === id)?.status);
    };
    await expect.poll(statuses, { timeout: 30_000 }).toEqual(['rendering', 'queued', 'queued', 'queued']);

    await openQueue(page);
    // Every waiting row offers Start now; the running row does not.
    await expect(row(page, ids[0]).locator('[data-queue-start-now]')).toHaveCount(0);
    await row(page, ids[3]).locator('[data-queue-start-now]').click();
    await expect.poll(statuses, { timeout: 15_000 }).toEqual(['rendering', 'queued', 'queued', 'rendering']);

    // A paused queue: Start now still starts the job, and the queue stays paused.
    await page.getByRole('button', { name: 'Pause queue' }).filter({ visible: true }).click();
    await expect(row(page, ids[2]).locator('[data-render-wait="paused"]')).toBeVisible();
    await row(page, ids[2]).locator('[data-queue-start-now]').click();
    await expect.poll(async () => (await statuses())[2], { timeout: 15_000 }).toBe('rendering');
    expect((await statuses())[1]).toBe('queued');
    await expect(page.locator('[data-queue-paused]').filter({ visible: true })).toBeVisible();

    for (const id of ids) await callApi(page, 'renderQueueCancel', { id });
    await page.getByRole('button', { name: 'Resume queue' }).filter({ visible: true }).click();
  } finally {
    await closeApp(app);
    rmSync(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 500 });
  }
});
