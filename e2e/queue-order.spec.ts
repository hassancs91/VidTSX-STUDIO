// App test for priority, reorder and the source label (T17). Starts the BUILT
// app on its own throwaway profile. With one render running, four jobs wait;
// they are re-prioritised and moved (through the Queue screen and the IPC),
// moving the top job up or a running job does nothing and shows no error,
// and after a restart the order is the same and the high job starts first.
import { test, expect, type Page } from '@playwright/test';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { launch, mainWindow, closeApp, callApi, listJobs, openQueue, row } from './helpers/app';

const TSX = `import React from 'react';
import { AbsoluteFill, interpolate, useCurrentFrame } from 'remotion';
export const compositionConfig = { id: 'order-test', width: 640, height: 360, fps: 30, durationInFrames: 9000 };
const Shot: React.FC = () => {
  const frame = useCurrentFrame();
  const x = interpolate(frame, [0, 8999], [0, 600]);
  return (
    <AbsoluteFill style={{ backgroundColor: '#213' }}>
      <div style={{ position: 'absolute', left: x, top: 40, width: 30, height: 30, background: '#30a0e0' }} />
    </AbsoluteFill>
  );
};
export default Shot;
`;

async function submit(page: Page, filePath: string, outputPath: string): Promise<string> {
  const res = await callApi<{ success: boolean; error?: string; job?: { id: string } }>(page, 'renderQueueSubmit', {
    filePath, fileName: filePath.split(/[/\\]/).pop(), compositionId: 'order-test', codec: 'h264', width: 640, height: 360,
    fps: 30, crf: 28, muted: true, scale: 1, everyNthFrame: 1, numberOfGifLoops: null, transparent: false, cpuUsage: null,
    gpuBackend: 'swangle', hardwareAcceleration: 'disable', outputPath,
  });
  expect(res.success, res.error).toBe(true);
  return (res.job as { id: string }).id;
}

/** Row ids in the order the Queue screen shows them. */
const screenOrder = (page: Page) =>
  page.locator('[data-render-job]').filter({ visible: true }).evaluateAll((els) => els.map((e) => e.getAttribute('data-render-job')));

test('queue order: priority, move up/down, source label, kept across a restart', async () => {
  test.setTimeout(300_000);
  const profile = mkdtempSync(join(tmpdir(), 'vidtsx-order-'));
  const files: Record<string, string> = {};
  for (const name of ['blocker', 'a', 'b', 'c', 'd']) {
    files[name] = join(profile, `${name}.tsx`);
    writeFileSync(files[name], TSX, 'utf8');
  }
  let app = await launch(profile);
  const ids: Record<string, string> = {};
  try {
    let page = await mainWindow(app);
    await openQueue(page);
    // With no jobs the screen shows its empty state.
    await expect(page.locator('[data-queue-state="empty"]').filter({ visible: true })).toBeVisible();

    for (const name of ['blocker', 'a', 'b', 'c', 'd']) ids[name] = await submit(page, files[name], join(profile, `${name}.mp4`));
    await expect.poll(async () => (await listJobs(page)).find((j) => j.id === ids.blocker)?.status, { timeout: 30_000 }).toBe('rendering');
    const order = async () => screenOrder(page);
    const named = (list: Array<string | null>) => list.map((id) => Object.keys(ids).find((k) => ids[k] === id));
    await expect.poll(async () => named(await order())).toEqual(['blocker', 'a', 'b', 'c', 'd']);

    // Source label and waiting reason on the rows.
    await expect(row(page, ids.a).locator('[data-render-source]')).toHaveText('TSX Creator');
    await expect(row(page, ids.a).locator('[data-render-wait="limit"]')).toBeVisible();
    await expect(row(page, ids.blocker).locator('[data-render-wait]')).toHaveCount(0);

    // c to high (IPC); a down, b to low, d up (the screen).
    expect((await callApi<{ success: boolean }>(page, 'renderQueueSetPriority', { id: ids.c, priority: 2 })).success).toBe(true);
    await expect.poll(async () => named(await order())).toEqual(['blocker', 'c', 'a', 'b', 'd']);
    await page.getByRole('button', { name: 'Move a.tsx down' }).filter({ visible: true }).click();
    await expect.poll(async () => named(await order())).toEqual(['blocker', 'c', 'b', 'a', 'd']);
    await page.getByLabel('Priority for b.tsx').filter({ visible: true }).selectOption({ label: 'Low' });
    await expect.poll(async () => named(await order())).toEqual(['blocker', 'c', 'a', 'd', 'b']);
    await page.getByRole('button', { name: 'Move d.tsx up' }).filter({ visible: true }).click();
    await expect.poll(async () => named(await order())).toEqual(['blocker', 'c', 'd', 'a', 'b']);

    // The top job up, and a started job: nothing changes, no error anywhere.
    await page.getByRole('button', { name: 'Move c.tsx up' }).filter({ visible: true }).click();
    expect(await callApi(page, 'renderQueueMove', { id: ids.blocker, direction: 'down' })).toEqual({ success: true });
    expect(await callApi(page, 'renderQueueSetPriority', { id: ids.blocker, priority: 0 })).toEqual({ success: true });
    await expect(page.locator('[data-queue-notice]').filter({ visible: true })).toHaveCount(0);
    expect(named(await order())).toEqual(['blocker', 'c', 'd', 'a', 'b']);

    // Restart: the running job goes back to waiting; the high job starts first
    // and the rest keep their order.
    await closeApp(app);
    app = await launch(profile);
    page = await mainWindow(app);
    await openQueue(page);
    await expect.poll(async () => named(await order()), { timeout: 30_000 }).toEqual(['c', 'blocker', 'd', 'a', 'b']);
    await expect.poll(async () => (await listJobs(page)).find((j) => j.id === ids.c)?.status, { timeout: 30_000 }).toBe('rendering');
    const jobs = await listJobs(page);
    expect(jobs.filter((j) => j.status === 'queued').map((j) => j.id)).toEqual([ids.blocker, ids.d, ids.a, ids.b]);

    for (const id of Object.values(ids)) await callApi(page, 'renderQueueCancel', { id });
  } finally {
    await closeApp(app);
    rmSync(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 500 });
  }
});
