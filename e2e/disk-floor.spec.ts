// App test for the disk floor (T16). Starts the BUILT app on its own
// throwaway profile: a bad floor is refused in plain words (IPC and the
// Settings screen); with the floor above the real free space a render stays
// waiting and its row names the drive; lowering the floor starts it.
import { test, expect, type Page } from '@playwright/test';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, parse } from 'node:path';
import { launch, mainWindow, closeApp, callApi, listJobs, openQueue, row } from './helpers/app';

const TSX = `import React from 'react';
import { AbsoluteFill } from 'remotion';
export const compositionConfig = { id: 'disk-floor', width: 320, height: 180, fps: 30, durationInFrames: 30 };
const Shot: React.FC = () => <AbsoluteFill style={{ backgroundColor: '#123' }} />;
export default Shot;
`;

interface LimitsRes { success: boolean; error?: string; limits?: { diskFloorGb: number } }

async function submit(page: Page, filePath: string, outputPath: string): Promise<string> {
  const res = await callApi<{ success: boolean; error?: string; job?: { id: string } }>(page, 'renderQueueSubmit', {
    filePath, fileName: 'disk-floor.tsx', compositionId: 'disk-floor', codec: 'h264', width: 320, height: 180, fps: 30,
    crf: 28, muted: true, scale: 1, everyNthFrame: 1, numberOfGifLoops: null, transparent: false, cpuUsage: null,
    gpuBackend: 'swangle', hardwareAcceleration: 'disable', outputPath,
  });
  expect(res.success, res.error).toBe(true);
  return (res.job as { id: string }).id;
}

test('disk floor: a render waits while its drive is under the floor and starts when the floor drops', async () => {
  test.setTimeout(180_000);
  const profile = mkdtempSync(join(tmpdir(), 'vidtsx-disk-'));
  const tsx = join(profile, 'disk-floor.tsx');
  writeFileSync(tsx, TSX, 'utf8');
  const drive = parse(profile).root.replace(/[\\/]+$/, '').toUpperCase();
  const app = await launch(profile);
  try {
    const page = await mainWindow(app);
    expect((await callApi<LimitsRes>(page, 'renderQueueLimitsGet')).limits?.diskFloorGb).toBe(5);

    // Refused: below 0 and not a number; the old value stays.
    for (const bad of [-1, 'lots']) {
      const res = await callApi<LimitsRes>(page, 'renderQueueLimitsSet', { diskFloorGb: bad });
      expect(res).toEqual({ success: false, error: 'Free space to keep must be a number of GB from 0 to 100000.' });
    }
    await page.getByTitle('Settings').filter({ visible: true }).first().click();
    const field = page.getByLabel('Free space to keep (GB)');
    await expect(field).toHaveValue('5');
    await field.fill('-2');
    await field.press('Enter');
    await expect(page.getByRole('alert').filter({ hasText: 'number of GB from 0 to 100000' })).toBeVisible();
    await expect(field).toHaveValue('5');
    // Far above any real drive's free space.
    await field.fill('90000');
    await field.press('Enter');
    await expect.poll(async () => (await callApi<LimitsRes>(page, 'renderQueueLimitsGet')).limits?.diskFloorGb).toBe(90000);
    await page.keyboard.press('Escape');

    const id = await submit(page, tsx, join(profile, 'out.mp4'));
    await openQueue(page);
    await expect(row(page, id).locator('[data-render-wait="disk"]')).toHaveText(`Waiting for disk space: drive ${drive} is nearly full`);
    // It stays waiting (well past a recheck).
    await page.waitForTimeout(12_000);
    expect((await listJobs(page)).find((j) => j.id === id)?.status).toBe('queued');

    // Lower the floor: it starts and finishes.
    expect((await callApi<LimitsRes>(page, 'renderQueueLimitsSet', { diskFloorGb: 0.5 })).success).toBe(true);
    await expect.poll(async () => (await listJobs(page)).find((j) => j.id === id)?.status, { timeout: 120_000, intervals: [500] }).toBe('done');
  } finally {
    await closeApp(app);
    rmSync(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 500 });
  }
});
