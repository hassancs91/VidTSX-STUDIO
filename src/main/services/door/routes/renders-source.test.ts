// POST /v1/renders with TSX source (T30), through the real source store on a
// temp folder and a fake queue.
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type http from 'http';
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync } from 'fs';
import os from 'os';
import path from 'path';
import { createDoorApp } from '../door-app';
import { closeServer, listenOnLocalhost } from '../door-listen';
import { rawRequest } from '../door-test-client';
import { fakeDoorQueue } from '../fake-door-queue';
import { createSourceStore } from '../source-store';
import { rendersRoute } from './renders';
import { memoryRequestIds } from '../request-ids';

const TOKEN = 't'.repeat(43);
const SHOT = `import React from 'react';
import { AbsoluteFill } from 'remotion';
export const compositionConfig = { id: 'inline', width: 320, height: 180, fps: 30, durationInFrames: 30 };
export default () => <AbsoluteFill style={{ background: '#123' }} />;
`;
let dir: string;
let server: http.Server;
let port: number;
let fake: ReturnType<typeof fakeDoorQueue>;
const sourcesDir = () => path.join(dir, 'door-sources');
const stored = () => (existsSync(sourcesDir()) ? readdirSync(sourcesDir()) : []);

beforeEach(async () => {
  dir = mkdtempSync(path.join(os.tmpdir(), 'door-source-'));
  fake = fakeDoorQueue();
  const requests = memoryRequestIds();
  const sources = createSourceStore({ folder: sourcesDir });
  const folders = async () => ({ outside: path.join(dir, 'outside'), allowed: [] });
  const app = createDoorApp({
    getToken: () => TOKEN,
    log: { info: () => undefined, warn: () => undefined },
    routes: [rendersRoute({ queue: async () => fake.queue, submit: async () => ({ queue: fake.queue, folders, storeSource: (s) => sources.store(s), requests }) })],
  });
  const r = await listenOnLocalhost(app, 0);
  if (!r.ok) throw new Error(r.error);
  server = r.server;
  port = r.port;
});
afterEach(async () => {
  await closeServer(server);
  rmSync(dir, { recursive: true, force: true });
});

const submit = (body: unknown) =>
  rawRequest(port, { method: 'POST', path: '/v1/renders', headers: { Authorization: `Bearer ${TOKEN}`, 'Content-Type': 'application/json' }, body: JSON.stringify(body) });

describe('POST /v1/renders with source', () => {
  it('stores the source under a generated name and queues that file', async () => {
    const res = await submit({ source: SHOT, sourceName: '../../escape' });
    expect(res.status).toBe(202);
    expect(res.json()).toMatchObject({ job: { compositionId: 'inline', source: 'outside' } });
    const file = fake.jobs[0].filePath;
    expect(path.dirname(file)).toBe(sourcesDir());
    expect(path.basename(file)).toMatch(/^escape-[0-9a-f-]{36}\.tsx$/);
    expect(readFileSync(file, 'utf8')).toBe(SHOT);
    expect(fake.jobs[0]).toMatchObject({ width: 320, height: 180, fps: 30 });
  });

  it.each([
    [`import { Box } from './box';\n${SHOT}`, '"./box"'],
    [`import gsap from 'gsap';\n${SHOT}`, '"gsap"'],
    [`${SHOT}\nconst broken = ;\n`, 'The source does not compile: '],
  ])('refuses bad source with 400 and a plain message, storing and queueing nothing', async (source, words) => {
    const res = await submit({ source });
    expect(res.status).toBe(400);
    const body = res.json() as { field: string; error: string };
    expect(body.field).toBe('source');
    expect(body.error).toContain(words);
    expect(body.error).not.toMatch(/\n\s+at /);
    expect(fake.jobs).toHaveLength(0);
    expect(stored()).toEqual([]);
  });

  it('refuses a missing composition before storing anything', async () => {
    const res = await submit({ source: SHOT, compositionId: 'other' });
    expect(res.status).toBe(400);
    expect(res.json()).toMatchObject({ field: 'compositionId' });
    expect(stored()).toEqual([]);
  });

  it('refuses both a file path and source', async () => {
    expect((await submit({ source: SHOT, filePath: path.join(dir, 'a.tsx') })).status).toBe(400);
  });
});
