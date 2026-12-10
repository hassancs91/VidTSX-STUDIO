// App test for downloading a finished render through the door (T33): a
// script submits source, waits for the job, downloads the file (cut off once
// and resumed with a Range request), and the downloaded file plays. A deleted
// output gets 410. Starts the BUILT app on its own throwaway profile.
import { test, expect } from '@playwright/test';
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, unlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { launch, mainWindow, closeApp, callApi } from './helpers/app';
import { doorCall, openDoor, testPort } from './helpers/door';

const SOURCE = `import React from 'react';
import { AbsoluteFill, interpolate, useCurrentFrame } from 'remotion';
export const compositionConfig = { id: 'download-me', width: 320, height: 180, fps: 30, durationInFrames: 60 };
export default () => {
  const x = interpolate(useCurrentFrame(), [0, 59], [0, 280]);
  return <AbsoluteFill style={{ backgroundColor: '#123' }}><div style={{ position: 'absolute', left: x, top: 70, width: 40, height: 40, background: '#f66' }} /></AbsoluteFill>;
};
`;
const FFPROBE = join(process.cwd(), 'node_modules', '@remotion', 'compositor-win32-x64-msvc', 'ffprobe.exe');

test('a script downloads a finished render by job id and it plays', async () => {
  test.setTimeout(240_000);
  const profile = mkdtempSync(join(tmpdir(), 'vidtsx-door-download-'));
  const videos = join(profile, 'videos');
  const app = await launch(profile);
  try {
    const page = await mainWindow(app);
    mkdirSync(videos, { recursive: true });
    expect((await callApi<{ success: boolean }>(page, 'settingsSetOutputFolder', { path: videos })).success).toBe(true);
    const port = await testPort();
    const token = await openDoor(page, port);

    const id = (await doorCall(port, '/v1/renders', { token, body: { source: SOURCE } })).json<{ job: { id: string } }>().job.id;
    // Not finished yet: 409 (or it already finished on a fast machine).
    const early = await doorCall(port, `/v1/renders/${id}/file`, { token });
    expect([409, 200]).toContain(early.status);
    let ended = false;
    for (let i = 0; i < 4 && !ended; i++) {
      const waited = (await doorCall(port, `/v1/renders/${id}/wait`, { token, timeoutMs: 70_000 })).json<{ ended: boolean; job: { state: string } }>();
      ended = waited.ended;
      if (ended) expect(waited.job.state).toBe('done');
    }
    expect(ended).toBe(true);

    // The whole file, then a "cut off" first part plus a Range request for the rest.
    const whole = await doorCall(port, `/v1/renders/${id}/file`, { token });
    expect(whole.status).toBe(200);
    expect(whole.headers['content-type']).toBe('video/mp4');
    expect(Number(whole.headers['content-length'])).toBe(whole.body.length);
    const cut = Math.floor(whole.body.length / 3);
    const rest = await doorCall(port, `/v1/renders/${id}/file`, { token, headers: { Range: `bytes=${cut}-` } });
    expect(rest.status).toBe(206);
    const resumed = Buffer.concat([whole.body.subarray(0, cut), rest.body]);
    expect(resumed.equals(whole.body)).toBe(true);

    // The downloaded file plays: 60 frames at 320x180.
    const local = join(profile, 'downloaded.mp4');
    writeFileSync(local, resumed);
    const probe = JSON.parse(execFileSync(FFPROBE, ['-v', 'error', '-count_frames', '-select_streams', 'v:0',
      '-show_entries', 'stream=width,height,nb_read_frames', '-of', 'json', local], { encoding: 'utf8' })) as { streams: Array<{ width: number; height: number; nb_read_frames: string }> };
    expect(probe.streams[0]).toMatchObject({ width: 320, height: 180, nb_read_frames: '60' });

    // A path is never taken; a deleted output gets 410.
    expect((await doorCall(port, `/v1/renders/..%2F..%2Fsettings.db/file`, { token })).status).toBe(404);
    const status = (await doorCall(port, `/v1/renders/${id}`, { token })).json<{ job: { outputFile: string } }>();
    // The file may be held a moment longer (the app reads it for its own view).
    const out = join(videos, 'outside', status.job.outputFile);
    await expect.poll(() => {
      try {
        unlinkSync(out);
        return true;
      } catch {
        return false;
      }
    }, { timeout: 15_000, intervals: [250] }).toBe(true);
    const gone = await doorCall(port, `/v1/renders/${id}/file`, { token });
    expect(gone.status).toBe(410);
  } finally {
    await closeApp(app);
    rmSync(profile, { recursive: true, force: true });
  }
});
