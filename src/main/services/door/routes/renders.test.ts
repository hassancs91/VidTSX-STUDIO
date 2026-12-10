import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type http from 'http';
import { existsSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from 'fs';
import os from 'os';
import path from 'path';
import { createDoorApp } from '../door-app';
import { closeServer, listenOnLocalhost } from '../door-listen';
import { rawRequest } from '../door-test-client';
import { fakeDoorQueue } from '../fake-door-queue';
import { rendersRoute } from './renders';
import { memoryRequestIds } from '../request-ids';

const TOKEN = 't'.repeat(43);
let dir: string;
let server: http.Server;
let port: number;
let fake: ReturnType<typeof fakeDoorQueue>;
const quiet = { info: () => undefined, warn: () => undefined };

beforeAll(() => {
  // Real form (T146): a job's output path is given back in its real, long form.
  dir = realpathSync.native(mkdtempSync(path.join(os.tmpdir(), 'door-renders-')));
  writeFileSync(path.join(dir, 'shot.tsx'), "export const compositionConfig = { id: 'shot', width: 320, height: 180, fps: 30, durationInFrames: 30 };\nexport default () => null;\n");
});
afterAll(() => rmSync(dir, { recursive: true, force: true }));

beforeEach(async () => {
  fake = fakeDoorQueue();
  const requests = memoryRequestIds();
  const folders = async () => ({ outside: path.join(dir, 'outside'), allowed: [path.join(dir, 'allowed')] });
  const app = createDoorApp({
    getToken: () => TOKEN,
    log: quiet,
    routes: [rendersRoute({ queue: async () => fake.queue, submit: async () => ({ queue: fake.queue, folders, requests }) })],
  });
  const r = await listenOnLocalhost(app, 0);
  if (!r.ok) throw new Error(r.error);
  server = r.server;
  port = r.port;
});
afterEach(async () => {
  await closeServer(server);
  rmSync(path.join(dir, 'outside'), { recursive: true, force: true });
});

const call = (method: string, p: string, body?: unknown, headers: Record<string, string> = {}) =>
  rawRequest(port, { method, path: p, headers: { Authorization: `Bearer ${TOKEN}`, 'Content-Type': 'application/json', ...headers }, body: body === undefined ? undefined : JSON.stringify(body) });
const submit = (body: unknown, headers?: Record<string, string>) => call('POST', '/v1/renders', body, headers);

describe('POST /v1/renders', () => {
  it('queues the file as an outside job at once, with a random id and its place', async () => {
    const res = await submit({ filePath: path.join(dir, 'shot.tsx'), props: { title: 'Hi' } }, { 'X-Caller-Name': 'my-script' });
    expect(res.status).toBe(202);
    const { job, place } = res.json() as { job: { id: string; state: string; source: string; callerName: string; compositionId: string }; place: number };
    expect(job).toMatchObject({ state: 'queued', source: 'outside', callerName: 'my-script', compositionId: 'shot' });
    expect(job.id).toMatch(/^[0-9a-f-]{36}$/);
    expect(place).toBe(1);
    expect(fake.jobs[0]).toMatchObject({ width: 320, height: 180, fps: 30, inputProps: { title: 'Hi' } });
    expect(existsSync(path.join(dir, 'outside'))).toBe(true);
  });

  it('cuts the caller name to 60 characters', async () => {
    await submit({ filePath: path.join(dir, 'shot.tsx') }, { 'X-Caller-Name': 'n'.repeat(90) });
    expect(fake.jobs[0].callerName).toBe('n'.repeat(60));
  });

  it('keeps an output path inside an allowed folder', async () => {
    const out = path.join(dir, 'allowed', 'x', 'a.mp4');
    expect((await submit({ filePath: path.join(dir, 'shot.tsx'), outputPath: out })).status).toBe(202);
    expect(fake.jobs[0].outputPath).toBe(out);
  });

  it.each([
    [{ outputPath: '../../evil.mp4' }, 'outputPath'],
    [{ outputPath: '<dir>/other/a.mp4' }, 'outputPath'],
    [{ filePath: '<dir>/missing.tsx' }, 'filePath'],
    [{ compositionId: 'nope' }, 'compositionId'],
    [{ codec: 'avi' }, 'codec'],
  ])('refuses %j with 400 naming %s, writing nothing', async (change, field) => {
    const fill = Object.fromEntries(Object.entries(change).map(([k, v]) => [k, v.replace('<dir>', dir)]));
    const res = await submit({ filePath: path.join(dir, 'shot.tsx'), ...fill });
    expect(res.status).toBe(400);
    expect(res.json()).toMatchObject({ field });
    expect(fake.jobs).toHaveLength(0);
    expect(existsSync(path.join(dir, 'outside'))).toBe(false);
    expect(existsSync(path.join(dir, 'other'))).toBe(false);
  });
});

describe('GET /v1/renders/:id and the list', () => {
  it('status of a known job, 404 for an unknown or one-off id', async () => {
    const { job } = (await submit({ filePath: path.join(dir, 'shot.tsx') })).json() as { job: { id: string } };
    expect((await call('GET', `/v1/renders/${job.id}`)).json()).toMatchObject({ job: { id: job.id, state: 'queued' } });
    const last = job.id.slice(-1);
    const changed = job.id.slice(0, -1) + (last === '0' ? '1' : '0');
    expect((await call('GET', `/v1/renders/${changed}`)).status).toBe(404);
    expect((await call('GET', '/v1/renders/1')).status).toBe(404);
    expect((await call('GET', '/v1/renders/..%2F..%2Fetc')).status).toBe(404);
  });

  it('lists every job a page at a time, in-app ones included', async () => {
    for (let i = 0; i < 3; i++) await submit({ filePath: path.join(dir, 'shot.tsx') });
    fake.jobs[1].source = 'tsx-creator';
    const page = (await call('GET', '/v1/renders?offset=1&limit=1')).json() as { jobs: Array<{ source: string; state: string; progress: number }>; total: number };
    expect(page.total).toBe(3);
    expect(page.jobs).toHaveLength(1);
    expect(page.jobs[0]).toMatchObject({ source: 'tsx-creator', state: 'queued', progress: 0 });
    expect(((await call('GET', '/v1/renders')).json() as { limit: number }).limit).toBe(50);
  });

  it.each([['limit=0'], ['limit=101'], ['offset=-1'], ['limit=abc']])('refuses ?%s with 400', async (q) => {
    expect((await call('GET', `/v1/renders?${q}`)).status).toBe(400);
  });
});
