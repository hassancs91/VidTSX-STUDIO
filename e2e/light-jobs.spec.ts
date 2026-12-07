// App test for light jobs (T15). Starts the BUILT app on its own throwaway
// profile: a long render runs; three stills asked for meanwhile, two start at
// once beside the render and the third waits for one of them; every still
// finishes while the render carries on, and the rows say light or heavy.
import { test, expect, type Page } from '@playwright/test';
import { mkdtempSync, rmSync, writeFileSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { launch, mainWindow, closeApp, callApi, listJobs, openQueue, row } from './helpers/app';

const LONG = `import React from 'react';
import { AbsoluteFill, interpolate, useCurrentFrame } from 'remotion';
export const compositionConfig = { id: 'long-render', width: 640, height: 360, fps: 30, durationInFrames: 9000 };
const Shot: React.FC = () => {
  const x = interpolate(useCurrentFrame(), [0, 8999], [0, 600]);
  return <AbsoluteFill style={{ backgroundColor: '#123' }}><div style={{ position: 'absolute', left: x, width: 30, height: 30, background: '#e0a030' }} /></AbsoluteFill>;
};
export default Shot;
`;

// A still that holds its frame for 6 s (delayRender), so the test can see two
// stills running while the third waits.
const SLOW_STILL = `import React, { useState } from 'react';
import { AbsoluteFill, continueRender, delayRender } from 'remotion';
export const compositionConfig = { id: 'slow-still', width: 320, height: 180, fps: 30, durationInFrames: 30 };
const Shot: React.FC = () => {
  const [handle] = useState(() => delayRender('slow still'));
  React.useEffect(() => {
    const t = setTimeout(() => continueRender(handle), 6000);
    return () => clearTimeout(t);
  }, [handle]);
  return <AbsoluteFill style={{ backgroundColor: '#2f9e8f' }} />;
};
export default Shot;
`;

async function submit(page: Page, filePath: string, compositionId: string, outputPath: string, still: boolean): Promise<string> {
  const res = await callApi<{ success: boolean; error?: string; job?: { id: string } }>(page, 'renderQueueSubmit', {
    filePath, fileName: filePath.split(/[/\\]/).pop(), compositionId, codec: 'h264', width: 640, height: 360, fps: 30,
    crf: 28, muted: true, scale: 1, everyNthFrame: 1, numberOfGifLoops: null, transparent: false, cpuUsage: null,
    gpuBackend: 'swangle', hardwareAcceleration: 'disable', outputPath, ...(still ? { kind: 'still', stillFrame: 10 } : {}),
  });
  expect(res.success, res.error).toBe(true);
  return (res.job as { id: string }).id;
}

test('light jobs: stills run beside a long render, two at once', async () => {
  test.setTimeout(300_000);
  const profile = mkdtempSync(join(tmpdir(), 'vidtsx-light-'));
  const long = join(profile, 'long.tsx');
  const slow = join(profile, 'slow.tsx');
  writeFileSync(long, LONG, 'utf8');
  writeFileSync(slow, SLOW_STILL, 'utf8');
  const app = await launch(profile);
  try {
    const page = await mainWindow(app);
    const render = await submit(page, long, 'long-render', join(profile, 'long.mp4'), false);
    await expect.poll(async () => (await listJobs(page)).find((j) => j.id === render)?.status, { timeout: 30_000 }).toBe('rendering');

    const stills: string[] = [];
    for (const n of [1, 2, 3]) stills.push(await submit(page, slow, 'slow-still', join(profile, `still-${n}.png`), true));
    const states = async () => {
      const jobs = await listJobs(page);
      return [render, ...stills].map((id) => jobs.find((j) => j.id === id)?.status);
    };
    // Two stills start at once beside the render; the third waits.
    await expect.poll(states, { timeout: 30_000, intervals: [250] }).toEqual(['rendering', 'rendering', 'rendering', 'queued']);

    await openQueue(page);
    await expect(row(page, stills[0]).locator('[data-render-lane]')).toHaveText('Light');
    await expect(row(page, render).locator('[data-render-lane]')).toHaveText('Heavy');

    // The third starts when one ends, all three finish, the render carries on.
    await expect.poll(states, { timeout: 120_000, intervals: [500] }).toEqual(['rendering', 'done', 'done', 'done']);
    for (const n of [1, 2, 3]) expect(statSync(join(profile, `still-${n}.png`)).size).toBeGreaterThan(0);
    await callApi(page, 'renderQueueCancel', { id: render });
  } finally {
    await closeApp(app);
    rmSync(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 500 });
  }
});
