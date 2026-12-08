// App test for flow renders in the queue (T22). Starts the BUILT app on its
// own throwaway profile. A local-only flow (a video file -> Join with
// Transition, which renders with Remotion; no AI provider) runs while a long
// TSX Creator render holds the only heavy place:
//   1. the flow's render waits as "Flow: <name>", then runs when the long
//      render ends, and the flow finishes;
//   2. waiting again, the flow screen shows the wait and Start now, whose
//      click runs it beside the long render;
//   3. cancelled from the queue, the flow step fails in plain words.
import { test, expect, type Page } from '@playwright/test';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { launch, mainWindow, closeApp, callApi, listJobs, openQueue, row, type QueueRow } from './helpers/app';

const FLOW_NAME = 'Queue test flow';

const LONG = `import React from 'react';
import { AbsoluteFill, interpolate, useCurrentFrame } from 'remotion';
export const compositionConfig = { id: 'long-render', width: 640, height: 360, fps: 30, durationInFrames: 9000 };
const Shot: React.FC = () => {
  const x = interpolate(useCurrentFrame(), [0, 8999], [0, 600]);
  return <AbsoluteFill style={{ backgroundColor: '#123' }}><div style={{ position: 'absolute', left: x, width: 30, height: 30, background: '#e0a030' }} /></AbsoluteFill>;
};
export default Shot;
`;

const CLIP = `import React from 'react';
import { AbsoluteFill } from 'remotion';
export const compositionConfig = { id: 'clip', width: 320, height: 180, fps: 30, durationInFrames: 30 };
const Shot: React.FC = () => <AbsoluteFill style={{ backgroundColor: '#2f9e8f' }} />;
export default Shot;
`;

type Job = QueueRow & { source?: string; callerName?: string; sourceRef?: string; waitReason?: string };

async function submit(page: Page, filePath: string, compositionId: string, outputPath: string, frames: { w: number; h: number }): Promise<string> {
  const res = await callApi<{ success: boolean; error?: string; job?: { id: string } }>(page, 'renderQueueSubmit', {
    filePath, fileName: filePath.split(/[/\\]/).pop(), compositionId, codec: 'h264', width: frames.w, height: frames.h, fps: 30,
    crf: 28, muted: true, scale: 1, everyNthFrame: 1, numberOfGifLoops: null, transparent: false, cpuUsage: null,
    gpuBackend: 'swangle', hardwareAcceleration: 'disable', outputPath,
  });
  expect(res.success, res.error).toBe(true);
  return (res.job as { id: string }).id;
}

const status = async (page: Page, id: string) => (await listJobs(page)).find((j) => j.id === id)?.status;

function flowDoc(clipPath: string) {
  return {
    formatVersion: 2,
    id: 'placeholder',
    name: FLOW_NAME,
    description: '',
    params: [],
    graph: {
      nodes: [
        { id: 'n-clip', toolId: 'input_video_file', position: { x: 0, y: 0 }, config: { filePath: clipPath, entryId: '' }, pause: false },
        { id: 'n-join', toolId: 'join_clips', position: { x: 300, y: 0 }, config: { transition: 'cut', name: 'joined' }, pause: false },
      ],
      edges: [{ id: 'e1', source: 'n-clip', sourceHandle: 'video', target: 'n-join', targetHandle: 'videos' }],
      viewport: { x: 0, y: 0, zoom: 1 },
    },
    outputs: [{ nodeId: 'n-join', handle: 'video', label: 'Video' }],
    origin: null,
  };
}

async function startRun(page: Page, flowId: string): Promise<string> {
  const res = await callApi<{ success: boolean; error?: string; runId?: string }>(page, 'flowsRunStart', { flowId, mode: 'unattended', params: {} });
  expect(res.success, res.error).toBe(true);
  return res.runId as string;
}

async function runOf(page: Page, runId: string) {
  const res = await callApi<{ run?: { status: string; error?: string; nodes: Record<string, { status: string; error?: string }> } }>(page, 'flowsRunGet', { runId });
  return res.run;
}

async function flowJob(page: Page, runId: string): Promise<Job> {
  let found: Job | undefined;
  await expect.poll(async () => {
    found = ((await listJobs(page)) as Job[]).find((j) => j.sourceRef === runId);
    return found?.status;
  }, { timeout: 60_000, intervals: [250] }).toBeTruthy();
  return found as Job;
}

test('flow renders go through the queue: wait their turn, Start now on the flow screen, cancel fails the step', async () => {
  test.setTimeout(420_000);
  const profile = mkdtempSync(join(tmpdir(), 'vidtsx-flowq-'));
  const long = join(profile, 'long.tsx');
  const clipTsx = join(profile, 'clip.tsx');
  writeFileSync(long, LONG, 'utf8');
  writeFileSync(clipTsx, CLIP, 'utf8');
  const app = await launch(profile);
  try {
    const page = await mainWindow(app);
    const clipPath = join(profile, 'clip.mp4');
    const clip = await submit(page, clipTsx, 'clip', clipPath, { w: 320, h: 180 });
    await expect.poll(() => status(page, clip), { timeout: 120_000 }).toBe('done');

    const created = await callApi<{ success: boolean; error?: string; project?: { id: string } }>(page, 'flowsProjectCreate', {
      name: FLOW_NAME, graphJson: JSON.stringify(flowDoc(clipPath)),
    });
    expect(created.success, created.error).toBe(true);
    const flowId = (created.project as { id: string }).id;

    // 1. Limit 1, a render running: the flow's render waits, then runs, and the flow finishes.
    const first = await submit(page, long, 'long-render', join(profile, 'long-1.mp4'), { w: 640, h: 360 });
    await expect.poll(() => status(page, first), { timeout: 60_000 }).toBe('rendering');
    const run1 = await startRun(page, flowId);
    const job1 = await flowJob(page, run1);
    expect(job1).toMatchObject({ source: 'flow', callerName: FLOW_NAME, status: 'queued', waitReason: 'limit' });
    await openQueue(page);
    await expect(row(page, job1.id)).toContainText(`Flow: ${FLOW_NAME}`);
    await page.waitForTimeout(2_000);
    expect((await runOf(page, run1))?.status).toBe('running');
    await callApi(page, 'renderQueueCancel', { id: first });
    await expect.poll(async () => (await runOf(page, run1))?.status, { timeout: 180_000, intervals: [500] }).toBe('success');
    expect(await status(page, job1.id)).toBe('done');

    // 2. Waiting again: the flow screen shows why, and Start now runs it beside the long render.
    const second = await submit(page, long, 'long-render', join(profile, 'long-2.mp4'), { w: 640, h: 360 });
    await expect.poll(() => status(page, second), { timeout: 60_000 }).toBe('rendering');
    const run2 = await startRun(page, flowId);
    const job2 = await flowJob(page, run2);
    await page.getByRole('button', { name: /^Flows$/ }).filter({ visible: true }).first().click();
    await page.locator(`[data-flow-card="${flowId}"]`).filter({ visible: true }).first().click();
    const notice = page.locator(`[data-waiting-render="${job2.id}"]`).filter({ visible: true });
    await expect(notice).toContainText('Waiting for a free place');
    await notice.getByRole('button', { name: /^Start .* now$/ }).click();
    await expect.poll(() => status(page, job2.id), { timeout: 30_000 }).not.toBe('queued');
    expect(await status(page, second)).toBe('rendering');
    await expect.poll(async () => (await runOf(page, run2))?.status, { timeout: 180_000, intervals: [500] }).toBe('success');

    // 3. Cancelled from the queue while it waits: the flow step fails in plain words.
    const run3 = await startRun(page, flowId);
    const job3 = await flowJob(page, run3);
    expect(job3.status).toBe('queued');
    const cancelled = await callApi<{ success: boolean; error?: string }>(page, 'renderQueueCancel', { id: job3.id });
    expect(cancelled.success, cancelled.error).toBe(true);
    await expect.poll(async () => (await runOf(page, run3))?.status, { timeout: 60_000 }).toBe('error');
    expect((await runOf(page, run3))?.nodes['n-join'].error).toContain('cancelled from the render queue');
    // A flow's render has no Retry on the Queue screen: it is started again from the flow.
    await openQueue(page);
    await expect(row(page, job3.id).getByRole('button', { name: 'Retry' })).toHaveCount(0);
    await callApi(page, 'renderQueueCancel', { id: second });
  } finally {
    await closeApp(app);
    rmSync(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 500 });
  }
});
