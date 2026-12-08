// App test for following door jobs (T31): a script waits on one job (the
// call returns when it ends), streams another to the end (state, progress,
// done), and streams a third that the user cancels in the app window - the
// stream shows it within seconds. A dropped stream reconnects to the current
// state. Starts the BUILT app on its own throwaway profile.
import { test, expect } from '@playwright/test';
import http from 'node:http';
import { mkdirSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { launch, mainWindow, closeApp, callApi } from './helpers/app';
import { doorCall, openDoor, testPort } from './helpers/door';

const shot = (id: string, frames: number) => `import React from 'react';
import { AbsoluteFill, interpolate, useCurrentFrame } from 'remotion';
export const compositionConfig = { id: '${id}', width: 320, height: 180, fps: 30, durationInFrames: ${frames} };
export default () => {
  const x = interpolate(useCurrentFrame(), [0, ${frames - 1}], [0, 280]);
  return <AbsoluteFill style={{ backgroundColor: '#132' }}><div style={{ position: 'absolute', left: x, top: 70, width: 40, height: 40, background: '#fc3' }} /></AbsoluteFill>;
};
`;

interface Job { id: string; state: string }

/** An open event stream, as a script would read it. */
function openStream(port: number, token: string, id: string) {
  const events: Array<{ event: string; data: Record<string, unknown> }> = [];
  let ended = false;
  let buffer = '';
  const req = http.request({ host: '127.0.0.1', port, path: `/v1/renders/${id}/events`, headers: { Authorization: `Bearer ${token}`, 'X-Caller-Name': 'e2e-stream' } }, (res) => {
    res.setEncoding('utf8');
    res.on('data', (chunk: string) => {
      buffer += chunk;
      let cut: number;
      while ((cut = buffer.indexOf('\n\n')) >= 0) {
        const block = buffer.slice(0, cut);
        buffer = buffer.slice(cut + 2);
        const event = /^event: (.+)$/m.exec(block)?.[1];
        const data = /^data: (.+)$/m.exec(block)?.[1];
        if (event && data) events.push({ event, data: JSON.parse(data) as Record<string, unknown> });
      }
    });
    res.on('end', () => (ended = true));
  });
  req.on('error', () => (ended = true));
  req.end();
  return { events, ended: () => ended, drop: () => req.destroy() };
}

test('a script waits on one door job and streams others to the end', async () => {
  test.setTimeout(300_000);
  const profile = mkdtempSync(join(tmpdir(), 'vidtsx-door-follow-'));
  const videos = join(profile, 'videos');
  const app = await launch(profile);
  try {
    const page = await mainWindow(app);
    mkdirSync(videos, { recursive: true });
    expect((await callApi<{ success: boolean }>(page, 'settingsSetOutputFolder', { path: videos })).success).toBe(true);
    const port = await testPort();
    const token = await openDoor(page, port);
    const submit = async (id: string, frames: number) => {
      const res = await doorCall(port, '/v1/renders', { token, body: { source: shot(id, frames) } });
      expect(res.status).toBe(202);
      return res.json<{ job: Job }>().job.id;
    };
    // One at a time (the default limit): a runs first, then b, then c.
    const a = await submit('wait-me', 30);
    const b = await submit('stream-me', 150);
    const c = await submit('cancel-me', 600);

    // A dropped stream on b leaves it running; a reconnect gets the current state.
    const dropped = openStream(port, token, b);
    await expect.poll(() => dropped.events.length).toBeGreaterThan(0);
    dropped.drop();

    // Wait on a: each call returns within 60 s; ask again until it ended.
    let waited: { job: Job; ended: boolean } = { job: { id: a, state: 'queued' }, ended: false };
    for (let i = 0; i < 5 && !waited.ended; i++) {
      const started = Date.now();
      waited = (await doorCall(port, `/v1/renders/${a}/wait`, { token, timeoutMs: 70_000 })).json();
      expect(Date.now() - started).toBeLessThan(62_000);
    }
    expect(waited).toMatchObject({ ended: true, job: { id: a, state: 'done' } });
    // Waiting on an ended job returns at once.
    const again = Date.now();
    expect((await doorCall(port, `/v1/renders/${a}/wait`, { token })).json()).toMatchObject({ ended: true });
    expect(Date.now() - again).toBeLessThan(2_000);

    // Stream b to the end.
    const sb = openStream(port, token, b);
    await expect.poll(sb.ended, { timeout: 180_000, intervals: [500] }).toBe(true);
    const kinds = sb.events.map((e) => e.event);
    expect(kinds[0]).toBe('state');
    expect(kinds).toContain('progress');
    expect(kinds.at(-1)).toBe('done');
    expect(sb.events.at(-1)?.data).toMatchObject({ id: b, state: 'done' });

    // Stream c; the user cancels it in the app window; the stream shows it within seconds.
    const sc = openStream(port, token, c);
    await expect.poll(() => sc.events.some((e) => e.data.state === 'rendering'), { timeout: 60_000 }).toBe(true);
    const cancelledAt = Date.now();
    expect((await callApi<{ success: boolean }>(page, 'renderQueueCancel', { id: c })).success).toBe(true);
    await expect.poll(sc.ended, { timeout: 10_000, intervals: [100] }).toBe(true);
    expect(Date.now() - cancelledAt).toBeLessThan(5_000);
    expect(sc.events.at(-1)).toMatchObject({ event: 'done', data: { id: c, state: 'cancelled' } });

    // Unknown ids get 404.
    expect((await doorCall(port, '/v1/renders/not-a-job/wait', { token })).status).toBe(404);
    expect((await doorCall(port, '/v1/renders/not-a-job/events', { token })).status).toBe(404);
  } finally {
    await closeApp(app);
    rmSync(profile, { recursive: true, force: true });
  }
});
