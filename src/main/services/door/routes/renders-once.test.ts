// Repeats and the waiting cap on POST /v1/renders (T32), over real HTTP.
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type http from 'http';
import { mkdtempSync, rmSync, writeFileSync } from 'fs';
import os from 'os';
import path from 'path';
import { createDoorApp } from '../door-app';
import { closeServer, listenOnLocalhost } from '../door-listen';
import { rawRequest } from '../door-test-client';
import { fakeDoorQueue } from '../fake-door-queue';
import { memoryRequestIds } from '../request-ids';
import { MAX_WAITING_OUTSIDE } from '../submit-once';
import { rendersRoute } from './renders';

const TOKEN = 'r'.repeat(43);
let dir: string;
let file: string;
let server: http.Server;
let port: number;
let fake: ReturnType<typeof fakeDoorQueue>;

beforeAll(() => {
  dir = mkdtempSync(path.join(os.tmpdir(), 'door-once-'));
  file = path.join(dir, 'shot.tsx');
  writeFileSync(file, "export const compositionConfig = { id: 'shot', width: 320, height: 180, fps: 30, durationInFrames: 30 };\nexport default () => null;\n");
});
afterAll(() => rmSync(dir, { recursive: true, force: true }));
beforeEach(async () => {
  fake = fakeDoorQueue();
  const requests = memoryRequestIds();
  const folders = async () => ({ outside: path.join(dir, 'outside'), allowed: [] });
  const app = createDoorApp({
    getToken: () => TOKEN,
    log: { info: () => undefined, warn: () => undefined },
    routes: [rendersRoute({ queue: async () => fake.queue, submit: async () => ({ queue: fake.queue, folders, requests }) })],
  });
  const r = await listenOnLocalhost(app, 0);
  if (!r.ok) throw new Error(r.error);
  server = r.server;
  port = r.port;
});
afterEach(async () => closeServer(server));

const submit = (body: unknown) =>
  rawRequest(port, { method: 'POST', path: '/v1/renders', headers: { Authorization: `Bearer ${TOKEN}`, 'Content-Type': 'application/json' }, body: JSON.stringify(body) });

describe('request ids', () => {
  it('the same request twice (a retry) returns the same job and queues one', async () => {
    const first = await submit({ filePath: file, requestId: 'run-1', props: { a: 1, b: 2 } });
    const again = await submit({ props: { b: 2, a: 1 }, requestId: 'run-1', filePath: file });
    expect(first.status).toBe(202);
    expect(again.status).toBe(200);
    expect((again.json() as { job: { id: string }; repeated: boolean })).toMatchObject({ job: { id: (first.json() as { job: { id: string } }).job.id }, repeated: true });
    expect(fake.jobs).toHaveLength(1);
  });

  it('a double click (both at once) makes one job', async () => {
    const [a, b] = await Promise.all([submit({ filePath: file, requestId: 'click' }), submit({ filePath: file, requestId: 'click' })]);
    expect([a.status, b.status].sort()).toEqual([200, 202]);
    expect(fake.jobs).toHaveLength(1);
  });

  it('the same id with another body gets 409 and queues nothing more', async () => {
    await submit({ filePath: file, requestId: 'run-2' });
    const other = await submit({ filePath: file, requestId: 'run-2', props: { title: 'changed' } });
    expect(other.status).toBe(409);
    expect(other.json()).toMatchObject({ field: 'requestId' });
    expect(fake.jobs).toHaveLength(1);
  });

  it('an id whose job was cleared gets 409, not a second render', async () => {
    await submit({ filePath: file, requestId: 'run-3' });
    fake.jobs.splice(0);
    expect((await submit({ filePath: file, requestId: 'run-3' })).status).toBe(409);
    expect(fake.jobs).toHaveLength(0);
  });

  it('without an id every submit is a new job', async () => {
    await submit({ filePath: file });
    await submit({ filePath: file });
    expect(fake.jobs).toHaveLength(2);
  });
});

describe('the waiting cap', () => {
  it(`accepts ${MAX_WAITING_OUTSIDE} waiting outside jobs, refuses the next with 429, and accepts again once one starts`, async () => {
    for (let i = 0; i < MAX_WAITING_OUTSIDE; i++) expect((await submit({ filePath: file })).status).toBe(202);
    fake.jobs.push({ ...fake.jobs[0], id: 'in-app', source: 'tsx-creator' });
    const over = await submit({ filePath: file });
    expect(over.status).toBe(429);
    expect((over.json() as { error: string }).error).toContain('100 outside jobs are already waiting');
    expect(fake.jobs.filter((j) => j.source === 'outside')).toHaveLength(MAX_WAITING_OUTSIDE);
    fake.jobs[0].status = 'rendering';
    expect((await submit({ filePath: file })).status).toBe(202);
  });

  it('a repeat of a known request id is still answered when the queue is full', async () => {
    await submit({ filePath: file, requestId: 'early' });
    for (let i = 1; i < MAX_WAITING_OUTSIDE; i++) await submit({ filePath: file });
    expect((await submit({ filePath: file, requestId: 'early' })).status).toBe(200);
  });
});
