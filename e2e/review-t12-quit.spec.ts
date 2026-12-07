// Review T12 (worker 26): a NORMAL quit during a render counts as a crash.
// The job's restart count goes up, so two ordinary quits during one long render
// fail it with "the app closed twice during this render". Starts the BUILT app
// on its own throwaway profile, starts a long render, quits the normal way (not
// a kill) and relaunches. Expected failure until the fix task lands.
import { test, expect, type Page } from '@playwright/test';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { launch, mainWindow, closeApp, killApp, listJobs } from './helpers/app';

const LONG = `import React from 'react';
import { AbsoluteFill, interpolate, useCurrentFrame } from 'remotion';
export const compositionConfig = { id: 'quit-long', width: 640, height: 360, fps: 30, durationInFrames: 9000 };
const Shot: React.FC = () => {
  const x = interpolate(useCurrentFrame(), [0, 8999], [0, 600]);
  return <AbsoluteFill style={{ backgroundColor: '#123' }}><div style={{ position: 'absolute', left: x, top: 40, width: 30, height: 30, background: '#e0a030' }} /></AbsoluteFill>;
};
export default Shot;
`;

async function submitLong(page: Page, filePath: string, outputPath: string): Promise<string> {
  const res = (await page.evaluate(
    async ({ filePath, outputPath }) => {
      const api = (window as unknown as { api: Record<string, (d?: unknown) => Promise<unknown>> }).api;
      return api.renderQueueSubmit({
        filePath, fileName: 'quit-long.tsx', compositionId: 'quit-long', codec: 'h264', width: 640, height: 360, fps: 30,
        crf: 28, muted: true, gpuBackend: 'swangle', hardwareAcceleration: 'disable', outputPath,
      });
    },
    { filePath, outputPath },
  )) as { success: boolean; job?: { id: string }; error?: string };
  expect(res.success, res.error).toBe(true);
  return res.job!.id;
}

async function progressOf(page: Page, id: string): Promise<number> {
  return (await listJobs(page)).find((j) => j.id === id)?.progress ?? 0;
}

test.fail('a normal quit mid-render puts the job back without counting a close', async () => {
  test.setTimeout(600_000);
  const profile = mkdtempSync(join(tmpdir(), 'vidtsx-review-quit-'));
  const tsx = join(profile, 'quit-long.tsx');
  writeFileSync(tsx, LONG, 'utf8');
  let app = await launch(profile);
  try {
    let page = await mainWindow(app);
    const id = await submitLong(page, tsx, join(profile, 'quit-long.mp4'));
    await expect.poll(() => progressOf(page, id), { timeout: 180_000 }).toBeGreaterThanOrEqual(5);
    await closeApp(app);

    app = await launch(profile);
    page = await mainWindow(app);
    await expect.poll(async () => (await listJobs(page)).find((j) => j.id === id)?.status, { timeout: 60_000 }).toBe('rendering');
    const restarts = (await listJobs(page)).find((j) => j.id === id)?.restarts;
    expect(restarts ?? 0).toBe(0);
  } finally {
    await closeApp(app);
    await killApp(app);
    rmSync(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 500 });
  }
});
