// App test for submitting a render through the door (T29): a script sends a
// TSX file on this machine (with a relative import and an imported image),
// gets a job id at once, polls status until done, and the row shows on the
// Queue screen as "Outside: <caller>". Starts the BUILT app on its own
// throwaway profile; the output folder points into that profile.
import { test, expect } from '@playwright/test';
import { existsSync, mkdirSync, mkdtempSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { launch, mainWindow, closeApp, callApi, openQueue, row } from './helpers/app';
import { doorCall, openDoor, testPort } from './helpers/door';

const SHOT = `import React from 'react';
import { AbsoluteFill, Img, interpolate, useCurrentFrame } from 'remotion';
import { Box } from './parts/box';
import dot from './dot.png';
export const compositionConfig = { id: 'door-shot', width: 320, height: 180, fps: 30, durationInFrames: 45 };
const Shot: React.FC<{ title?: string }> = ({ title }) => {
  const x = interpolate(useCurrentFrame(), [0, 44], [0, 280]);
  return (
    <AbsoluteFill style={{ backgroundColor: '#123' }}>
      <Box left={x} />
      <Img src={dot} style={{ width: 20, height: 20 }} />
      <div style={{ color: 'white', position: 'absolute', bottom: 10 }}>{title}</div>
    </AbsoluteFill>
  );
};
export default Shot;
`;
const BOX = `import React from 'react';
export const Box: React.FC<{ left: number }> = ({ left }) => <div style={{ position: 'absolute', left, top: 80, width: 30, height: 30, background: '#e0a030' }} />;
`;
const DOT_PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8DwHwAFBQIAX8jx0gAAAABJRU5ErkJggg==', 'base64');

interface Job { id: string; state: string; source: string; callerName?: string; outputFile: string; error?: string }

test('a script submits a TSX file through the door and it renders', async () => {
  const profile = mkdtempSync(join(tmpdir(), 'vidtsx-door-submit-'));
  const work = join(profile, 'work');
  mkdirSync(join(work, 'parts'), { recursive: true });
  writeFileSync(join(work, 'shot.tsx'), SHOT);
  writeFileSync(join(work, 'parts', 'box.tsx'), BOX);
  writeFileSync(join(work, 'dot.png'), DOT_PNG);
  const videos = join(profile, 'videos');
  const app = await launch(profile);
  try {
    const page = await mainWindow(app);
    mkdirSync(videos, { recursive: true });
    const set = await callApi<{ success: boolean }>(page, 'settingsSetOutputFolder', { path: videos });
    expect(set.success).toBe(true);
    const port = await testPort();
    const token = await openDoor(page, port);

    // Bad requests name the field and queue nothing.
    const escape = await doorCall(port, '/v1/renders', { token, body: { filePath: join(work, 'shot.tsx'), outputPath: '../../evil.mp4' } });
    expect(escape.status).toBe(400);
    expect(escape.json()).toMatchObject({ field: 'outputPath' });
    expect((await doorCall(port, '/v1/renders', { token, body: { filePath: join(work, 'nope.tsx') } })).json()).toMatchObject({ field: 'filePath' });
    expect((await doorCall(port, '/v1/renders', { token, body: { filePath: join(work, 'shot.tsx'), compositionId: 'other' } })).json()).toMatchObject({ field: 'compositionId' });
    expect((await doorCall(port, '/v1/renders', { token, body: { filePath: join(work, 'shot.tsx'), codec: 'avi' } })).json()).toMatchObject({ field: 'codec' });

    const started = Date.now();
    const submitted = await doorCall(port, '/v1/renders', { token, body: { filePath: join(work, 'shot.tsx'), props: { title: 'From outside' } } });
    expect(submitted.status).toBe(202);
    expect(Date.now() - started).toBeLessThan(5_000);
    const { job, place } = submitted.json<{ job: Job; place: number }>();
    expect(job).toMatchObject({ source: 'outside', callerName: 'e2e-script' });
    // Waiting: its place (1 = next); already started (an idle queue starts it at once): null.
    expect(job.state === 'queued' ? place : null).toBe(job.state === 'queued' ? 1 : place);

    // Poll status until it ends.
    let last: Job = job;
    await expect
      .poll(async () => {
        last = (await doorCall(port, `/v1/renders/${job.id}`, { token })).json<{ job: Job }>().job;
        return last.state;
      }, { timeout: 150_000, intervals: [1000] })
      .toMatch(/done|error|cancelled/);
    expect(last.error).toBeUndefined();
    expect(last.state).toBe('done');
    const out = join(videos, 'outside', last.outputFile);
    expect(existsSync(out)).toBe(true);
    expect(statSync(out).size).toBeGreaterThan(1000);

    // The list shows it, a page at a time.
    const list = (await doorCall(port, '/v1/renders?limit=1', { token })).json<{ jobs: Job[]; total: number }>();
    expect(list.jobs).toHaveLength(1);
    expect(list.total).toBeGreaterThanOrEqual(1);
    expect((await doorCall(port, `/v1/renders/${job.id.slice(0, -1)}x`, { token })).status).toBe(404);

    // The Queue screen labels the row with the caller's name.
    await openQueue(page);
    await expect(row(page, job.id).locator('[data-render-source]')).toHaveText('Outside: e2e-script');
  } finally {
    await closeApp(app);
    rmSync(profile, { recursive: true, force: true });
  }
});
