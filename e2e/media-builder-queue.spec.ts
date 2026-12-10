// App test for the app's own renders in the queue (T23). Starts the BUILT
// app twice on its own throwaway profile. Launch 1 leaves a long render
// waiting. Launch 2 starts it again and, while it renders, runs a TSX build's
// stills (the builder's developer spike, VIDTSX_TSX_BUILDER_SPIKE: no AI
// provider) and a media render (a flow's Join with Transition): the builder
// stills run as a light job beside the long render and finish; the media
// render waits for the heavy place.
import { test, expect, type Page } from '@playwright/test';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { launch, mainWindow, closeApp, callApi, listJobs, type QueueRow } from './helpers/app';

type Job = QueueRow & { source?: string; kind?: string; fileName?: string; sourceRef?: string; waitReason?: string; attached?: boolean };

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

async function submit(page: Page, filePath: string, compositionId: string, outputPath: string, w: number, h: number): Promise<string> {
  const res = await callApi<{ success: boolean; error?: string; job?: { id: string } }>(page, 'renderQueueSubmit', {
    filePath, fileName: filePath.split(/[/\\]/).pop(), compositionId, codec: 'h264', width: w, height: h, fps: 30,
    crf: 28, muted: true, scale: 1, everyNthFrame: 1, numberOfGifLoops: null, transparent: false, cpuUsage: null,
    gpuBackend: 'swangle', hardwareAcceleration: 'disable', outputPath,
  });
  expect(res.success, res.error).toBe(true);
  return (res.job as { id: string }).id;
}

const jobs = async (page: Page) => (await listJobs(page)) as Job[];
const status = async (page: Page, id: string) => (await jobs(page)).find((j) => j.id === id)?.status;

test('builder stills run as a light job beside a long render; a media render waits for the heavy place', async () => {
  test.setTimeout(420_000);
  const profile = mkdtempSync(join(tmpdir(), 'vidtsx-mediaq-'));
  const long = join(profile, 'long.tsx');
  const clipTsx = join(profile, 'clip.tsx');
  writeFileSync(long, LONG, 'utf8');
  writeFileSync(clipTsx, CLIP, 'utf8');
  const clipPath = join(profile, 'clip.mp4');
  const spikeOut = join(profile, 'spike');
  const request = join(profile, 'spike-request.json');
  writeFileSync(request, JSON.stringify({ mode: 'libraries', outDir: spikeOut, sources: [{ name: 'lib', path: clipTsx, expect: 'ok', frames: [0, 15] }] }), 'utf8');

  // Launch 1: a clip for the media render, a flow that joins it, and a long render left waiting.
  let app = await launch(profile);
  let longId = '';
  let flowId = '';
  try {
    const page = await mainWindow(app);
    const clip = await submit(page, clipTsx, 'clip', clipPath, 320, 180);
    await expect.poll(() => status(page, clip), { timeout: 120_000 }).toBe('done');
    const created = await callApi<{ success: boolean; error?: string; project?: { id: string } }>(page, 'flowsProjectCreate', {
      name: 'Media test flow',
      graphJson: JSON.stringify({
        formatVersion: 2, id: 'placeholder', name: 'Media test flow', description: '', params: [],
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
      }),
    });
    expect(created.success, created.error).toBe(true);
    flowId = (created.project as { id: string }).id;
    longId = await submit(page, long, 'long-render', join(profile, 'long.mp4'), 640, 360);
    await expect.poll(() => status(page, longId), { timeout: 60_000 }).toBe('rendering');
  } finally {
    await closeApp(app);
  }

  // Launch 2: the long render starts again; the builder spike asks for stills meanwhile.
  app = await launch(profile, { VIDTSX_TSX_BUILDER_SPIKE: request });
  try {
    const page = await mainWindow(app);
    await expect.poll(() => status(page, longId), { timeout: 60_000 }).toBe('rendering');
    const runRes = await callApi<{ success: boolean; error?: string; runId?: string }>(page, 'flowsRunStart', { flowId, mode: 'unattended', params: {} });
    expect(runRes.success, runRes.error).toBe(true);

    // The media render waits for the heavy place (limit 1, the long render holds it).
    let media: Job | undefined;
    await expect.poll(async () => {
      media = (await jobs(page)).find((j) => j.sourceRef === runRes.runId);
      return media?.status;
    }, { timeout: 60_000, intervals: [250] }).toBe('queued');
    expect(media).toMatchObject({ kind: 'render', source: 'flow', waitReason: 'limit' });

    // The builder's stills: a light job that runs and finishes beside the long render.
    let stills: Job | undefined;
    await expect.poll(async () => {
      stills = (await jobs(page)).find((j) => j.fileName === 'Builder stills: lib');
      return stills?.status;
    }, { timeout: 120_000, intervals: [250] }).toBe('done');
    expect(stills).toMatchObject({ kind: 'still', source: 'tsx-creator', attached: true });
    expect(await status(page, longId)).toBe('rendering');
    expect(await status(page, (media as Job).id)).toBe('queued');
    await expect.poll(() => existsSync(join(spikeOut, 'spike-report.json')), { timeout: 60_000 }).toBe(true);
    const report = JSON.parse(readFileSync(join(spikeOut, 'spike-report.json'), 'utf8')) as { pass?: boolean };
    expect(report.pass).toBe(true);

    // Freeing the heavy place lets the media render run.
    await callApi(page, 'renderQueueCancel', { id: longId });
    await expect.poll(() => status(page, (media as Job).id), { timeout: 180_000, intervals: [500] }).toBe('done');
  } finally {
    await closeApp(app);
    rmSync(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 500 });
  }
});
