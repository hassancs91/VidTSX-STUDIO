// App test for cancel rights and safe retries through the door (T32): the
// same request id sent twice gives one job; the same id with another body is
// refused; a script cannot cancel a TSX Creator render (403, it carries on)
// but can cancel its own outside job. Starts the BUILT app on its own
// throwaway profile.
import { test, expect } from '@playwright/test';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { launch, mainWindow, closeApp, callApi, listJobs } from './helpers/app';
import { doorCall, openDoor, testPort } from './helpers/door';

const shot = (id: string, frames: number) => `import React from 'react';
import { AbsoluteFill, useCurrentFrame } from 'remotion';
export const compositionConfig = { id: '${id}', width: 320, height: 180, fps: 30, durationInFrames: ${frames} };
export default () => <AbsoluteFill style={{ backgroundColor: '#311', color: 'white' }}>{useCurrentFrame()}</AbsoluteFill>;
`;

test('a script retries a submit safely and cannot cancel an in-app render', async () => {
  test.setTimeout(240_000);
  const profile = mkdtempSync(join(tmpdir(), 'vidtsx-door-cancel-'));
  const videos = join(profile, 'videos');
  const app = await launch(profile);
  try {
    const page = await mainWindow(app);
    mkdirSync(videos, { recursive: true });
    expect((await callApi<{ success: boolean }>(page, 'settingsSetOutputFolder', { path: videos })).success).toBe(true);
    const port = await testPort();
    const token = await openDoor(page, port);

    // A TSX Creator render (the in-app kind), long enough to still run.
    const appFile = join(profile, 'in-app.tsx');
    writeFileSync(appFile, shot('in-app', 900));
    const inApp = await callApi<{ success: boolean; error?: string; job?: { id: string } }>(page, 'renderQueueSubmit', {
      filePath: appFile, fileName: 'in-app.tsx', compositionId: 'in-app', codec: 'h264', width: 320, height: 180, fps: 30,
      crf: 28, muted: true, scale: 1, everyNthFrame: 1, numberOfGifLoops: null, transparent: false, cpuUsage: null,
      gpuBackend: 'swangle', hardwareAcceleration: 'disable', outputPath: join(videos, 'in-app.mp4'),
    });
    expect(inApp.success, inApp.error).toBe(true);
    const inAppId = (inApp.job as { id: string }).id;

    // The same request twice: one job.
    const body = { source: shot('outside-shot', 300), requestId: 'e2e-retry-1', props: { n: 1 } };
    const first = await doorCall(port, '/v1/renders', { token, body });
    const again = await doorCall(port, '/v1/renders', { token, body });
    expect(first.status).toBe(202);
    expect(again.status).toBe(200);
    const outsideId = first.json<{ job: { id: string } }>().job.id;
    expect(again.json()).toMatchObject({ repeated: true, job: { id: outsideId } });
    const outsideRows = (await listJobs(page)).filter((j) => (j as { source?: string }).source === 'outside');
    expect(outsideRows).toHaveLength(1);
    // The same id with another body is refused.
    const changed = await doorCall(port, '/v1/renders', { token, body: { ...body, props: { n: 2 } } });
    expect(changed.status).toBe(409);

    // Cancelling the in-app render is refused and it carries on.
    await expect.poll(async () => (await listJobs(page)).find((j) => j.id === inAppId)?.status, { timeout: 60_000 }).toBe('rendering');
    const refused = await doorCall(port, `/v1/renders/${inAppId}/cancel`, { token, method: 'POST' });
    expect(refused.status).toBe(403);
    expect((await listJobs(page)).find((j) => j.id === inAppId)?.status).toBe('rendering');

    // Its own outside job (waiting behind the in-app one) can be cancelled.
    const own = await doorCall(port, `/v1/renders/${outsideId}/cancel`, { token, method: 'POST' });
    expect(own.status).toBe(200);
    expect(own.json()).toMatchObject({ job: { id: outsideId, state: 'cancelled' } });
    expect((await doorCall(port, `/v1/renders/${outsideId}/cancel`, { token, method: 'POST' })).status).toBe(409);
    expect((await doorCall(port, '/v1/renders/not-a-job/cancel', { token, method: 'POST' })).status).toBe(404);
    expect((await listJobs(page)).find((j) => j.id === inAppId)?.status).toBe('rendering');

    // Stop the in-app render from the app itself so the test ends quickly.
    await callApi(page, 'renderQueueCancel', { id: inAppId });
  } finally {
    await closeApp(app);
    rmSync(profile, { recursive: true, force: true });
  }
});
