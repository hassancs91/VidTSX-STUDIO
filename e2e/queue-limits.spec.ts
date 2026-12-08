// App test for Settings › Render queue (T14). Starts the BUILT app on its own
// throwaway profile: a bad limit is refused in plain words and the old value
// stays (through the Settings screen and the IPC), the limit at 2 runs two of
// three renders together, raising it starts the third at once, and the
// render's browser and ffmpeg run at below-normal priority.
import { test, expect, type Page } from '@playwright/test';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { launch, mainWindow, closeApp, callApi, listJobs } from './helpers/app';
import { descendantPriorities } from './helpers/processes';

const TSX = `import React from 'react';
import { AbsoluteFill, interpolate, useCurrentFrame } from 'remotion';
export const compositionConfig = { id: 'limits-test', width: 1280, height: 720, fps: 30, durationInFrames: 900 };
const Shot: React.FC = () => {
  const frame = useCurrentFrame();
  const x = interpolate(frame, [0, 899], [0, 1200]);
  return (
    <AbsoluteFill style={{ backgroundColor: '#123' }}>
      <div style={{ position: 'absolute', left: x, top: 70, width: 40, height: 40, background: '#2f9e8f' }} />
    </AbsoluteFill>
  );
};
export default Shot;
`;

interface Limits { heavyAtOnce: number; coresFree: number; totalCores: number }

async function submit(page: Page, filePath: string, outputPath: string): Promise<string> {
  const res = await callApi<{ success: boolean; error?: string; job?: { id: string } }>(page, 'renderQueueSubmit', {
    filePath, fileName: 'limits-test.tsx', compositionId: 'limits-test', codec: 'h264', width: 1280, height: 720, fps: 30,
    crf: 23, muted: true, scale: 1, everyNthFrame: 1, numberOfGifLoops: null, transparent: false, cpuUsage: null,
    gpuBackend: 'swangle', hardwareAcceleration: 'disable', outputPath,
  });
  expect(res.success, res.error).toBe(true);
  return (res.job as { id: string }).id;
}

const statuses = async (page: Page, ids: string[]) => {
  const jobs = await listJobs(page);
  return ids.map((id) => jobs.find((j) => j.id === id)?.status);
};

test('render queue limits: refusals, two at once, raising starts the next, low priority', async () => {
  test.setTimeout(600_000);
  const profile = mkdtempSync(join(tmpdir(), 'vidtsx-limits-'));
  const tsx = join(profile, 'limits-test.tsx');
  writeFileSync(tsx, TSX, 'utf8');
  const app = await launch(profile);
  try {
    const page = await mainWindow(app);
    const before = await callApi<{ success: boolean; limits: Limits }>(page, 'renderQueueLimitsGet');
    expect(before.limits).toMatchObject({ heavyAtOnce: 1, coresFree: Math.min(2, before.limits.totalCores - 1) });

    // Refused through the IPC: 0, a negative number and text; the old value stays.
    for (const bad of [0, -1, 'two']) {
      const res = await callApi<{ success: boolean; error?: string }>(page, 'renderQueueLimitsSet', { heavyAtOnce: bad });
      expect(res.success).toBe(false);
      expect(res.error).toBe('Renders at once must be a whole number from 1 to 8.');
    }
    expect((await callApi<{ limits: Limits }>(page, 'renderQueueLimitsGet')).limits.heavyAtOnce).toBe(1);

    // And through the Settings screen.
    await page.getByTitle('Settings').filter({ visible: true }).first().click();
    const field = page.getByLabel('Renders at once');
    await expect(field).toHaveValue('1');
    await field.fill('0');
    await field.press('Enter');
    await expect(page.getByRole('alert').filter({ hasText: 'whole number from 1 to 8' })).toBeVisible();
    await expect(field).toHaveValue('1');
    await field.fill('2');
    await field.press('Enter');
    await expect.poll(async () => (await callApi<{ limits: Limits }>(page, 'renderQueueLimitsGet')).limits.heavyAtOnce).toBe(2);
    await page.keyboard.press('Escape');

    // Limit 2: three renders, two run together.
    const ids = [];
    for (const n of [1, 2, 3]) ids.push(await submit(page, tsx, join(profile, `out-${n}.mp4`)));
    await expect.poll(() => statuses(page, ids), { timeout: 30_000 }).toEqual(['rendering', 'rendering', 'queued']);

    // The renders' processes run at below-normal priority (6), never normal (8).
    // A row says "rendering" while it still bundles; under load (the full smoke
    // run) its browser and ffmpeg start 20 s or more later, so the wait is long.
    const pid = app.process().pid as number;
    await expect.poll(() => {
      const procs = descendantPriorities(pid, /^(chrome-headless-shell|ffmpeg|remotion)\.exe$/i);
      return procs.length > 0 && procs.every((p) => p.priority < 8);
    }, { timeout: 120_000, intervals: [1_000] }).toBe(true);

    // Raising the limit while one waits starts it at once.
    expect((await callApi<{ success: boolean }>(page, 'renderQueueLimitsSet', { heavyAtOnce: 3 })).success).toBe(true);
    await expect.poll(() => statuses(page, ids), { timeout: 10_000 }).toEqual(['rendering', 'rendering', 'rendering']);
    await expect.poll(() => statuses(page, ids), { timeout: 400_000, intervals: [2_000] }).toEqual(['done', 'done', 'done']);
  } finally {
    await closeApp(app);
    rmSync(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 500 });
  }
});
