// GET /v1/renders/:id/wait and /events over real HTTP against a fake queue (T31).
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import http from 'http';
import { createDoorApp } from '../door-app';
import { closeServer, listenOnLocalhost } from '../door-listen';
import { rawRequest } from '../door-test-client';
import { fakeDoorQueue } from '../fake-door-queue';
import { jobFollowRoute, waitSeconds } from './job-follow';

const TOKEN = 'k'.repeat(43);
let server: http.Server;
let port: number;
let fake: ReturnType<typeof fakeDoorQueue>;
let id: string;
const auth = { Authorization: `Bearer ${TOKEN}` };

beforeEach(async () => {
  fake = fakeDoorQueue();
  id = (await fake.queue.submit({ filePath: 'C:/a.tsx', fileName: 'a.tsx', compositionId: 'a', codec: 'h264', width: 1, height: 1, fps: 30, source: 'outside' }, { callerName: 'x', defaultFolder: 'C:/out' })).id;
  const app = createDoorApp({ getToken: () => TOKEN, log: { info: () => undefined, warn: () => undefined }, routes: [jobFollowRoute({ queue: async () => fake.queue })] });
  const r = await listenOnLocalhost(app, 0);
  if (!r.ok) throw new Error(r.error);
  server = r.server;
  port = r.port;
});
afterEach(async () => closeServer(server));

const until = async (check: () => boolean, ms = 2000) => {
  const end = Date.now() + ms;
  while (!check()) {
    if (Date.now() > end) throw new Error('timed out');
    await new Promise((r) => setTimeout(r, 10));
  }
};

/** Opens the event stream; collects raw text until the server ends it or abort() is called. */
function stream(path: string) {
  let text = '';
  let ended = false;
  let status = 0;
  const req = http.request({ host: '127.0.0.1', port, path, headers: auth }, (res) => {
    status = res.statusCode ?? 0;
    res.setEncoding('utf8');
    res.on('data', (c: string) => (text += c));
    res.on('end', () => (ended = true));
  });
  req.on('error', () => (ended = true));
  req.end();
  return { text: () => text, ended: () => ended, status: () => status, abort: () => req.destroy(), events: () => [...text.matchAll(/event: (\w+)/g)].map((m) => m[1]) };
}

describe('waitSeconds', () => {
  it('takes 1 to 60, defaults to 60', () => {
    expect(waitSeconds(undefined)).toBe(60);
    expect(waitSeconds('1')).toBe(1);
    expect(waitSeconds('60')).toBe(60);
    for (const bad of ['0', '61', '-1', 'x', '1.5', ['1']]) expect(waitSeconds(bad)).toBeNull();
  });
});

describe('GET /v1/renders/:id/wait', () => {
  it('returns within a second of the job ending, with its final state', async () => {
    const pending = rawRequest(port, { path: `/v1/renders/${id}/wait`, headers: auth });
    await until(() => fake.listenerCount() === 1);
    const ended = Date.now();
    fake.update(id, { status: 'done' });
    const res = await pending;
    expect(Date.now() - ended).toBeLessThan(1000);
    expect(res.status).toBe(200);
    expect(res.json()).toMatchObject({ ended: true, job: { id, state: 'done' } });
    expect(fake.listenerCount()).toBe(0);
  });

  it('returns after the limit with the current state while the job still runs', async () => {
    fake.update(id, { status: 'rendering', progress: 30 });
    const started = Date.now();
    const res = await rawRequest(port, { path: `/v1/renders/${id}/wait?seconds=1`, headers: auth });
    expect(Date.now() - started).toBeGreaterThanOrEqual(900);
    expect(res.json()).toMatchObject({ ended: false, job: { state: 'rendering', progress: 30 } });
  });

  it('returns at once for an ended job', async () => {
    fake.update(id, { status: 'error', error: 'Plain words.' });
    const started = Date.now();
    const res = await rawRequest(port, { path: `/v1/renders/${id}/wait`, headers: auth });
    expect(Date.now() - started).toBeLessThan(500);
    expect(res.json()).toMatchObject({ ended: true, job: { state: 'error' } });
  });

  it('404 for an unknown id, 400 for a bad limit, and a caller that hangs up leaves no listener', async () => {
    expect((await rawRequest(port, { path: '/v1/renders/nope/wait', headers: auth })).status).toBe(404);
    expect((await rawRequest(port, { path: `/v1/renders/${id}/wait?seconds=61`, headers: auth })).status).toBe(400);
    const req = http.request({ host: '127.0.0.1', port, path: `/v1/renders/${id}/wait`, headers: auth });
    req.on('error', () => undefined);
    req.end();
    await until(() => fake.listenerCount() === 1);
    req.destroy();
    await until(() => fake.listenerCount() === 0);
  });
});

describe('GET /v1/renders/:id/events', () => {
  it('streams state, progress and the final result, then ends', async () => {
    const s = stream(`/v1/renders/${id}/events`);
    await until(() => s.events().length === 1);
    expect(s.status()).toBe(200);
    fake.update(id, { status: 'rendering' });
    fake.progress({ jobId: id, phase: 'rendering', percent: 42 });
    fake.update(id, { status: 'done' });
    await until(s.ended);
    expect(s.events()).toEqual(['state', 'state', 'progress', 'done']);
    expect(s.text()).toContain('"progress":42');
    expect(fake.listenerCount()).toBe(0);
  });

  it('a dropped stream leaves no listener and a reconnect picks up the current state', async () => {
    const first = stream(`/v1/renders/${id}/events`);
    await until(() => fake.listenerCount() === 1);
    first.abort();
    await until(() => fake.listenerCount() === 0);
    fake.update(id, { status: 'rendering', progress: 70 });
    const again = stream(`/v1/renders/${id}/events`);
    await until(() => again.events().length === 1);
    expect(again.text()).toContain('"state":"rendering"');
    expect(again.text()).toContain('"progress":70');
    again.abort();
    await until(() => fake.listenerCount() === 0);
  });

  it('404 for an unknown id, and 401 without the token', async () => {
    expect((await rawRequest(port, { path: '/v1/renders/nope/events', headers: auth })).status).toBe(404);
    expect((await rawRequest(port, { path: `/v1/renders/${id}/events` })).status).toBe(401);
    expect(fake.listenerCount()).toBe(0);
  });
});
