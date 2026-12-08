// POST /v1/renders/:id/cancel (T32, D10) over real HTTP against a fake queue.
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type http from 'http';
import { createDoorApp } from '../door-app';
import { closeServer, listenOnLocalhost } from '../door-listen';
import { rawRequest } from '../door-test-client';
import { fakeDoorQueue } from '../fake-door-queue';
import { cancelRoute } from './cancel';

const TOKEN = 'c'.repeat(43);
let server: http.Server;
let port: number;
let fake: ReturnType<typeof fakeDoorQueue>;

beforeEach(async () => {
  fake = fakeDoorQueue();
  const app = createDoorApp({
    getToken: () => TOKEN,
    log: { info: () => undefined, warn: () => undefined },
    routes: [cancelRoute({ queue: async () => fake.queue, log: { info: () => undefined } })],
  });
  const r = await listenOnLocalhost(app, 0);
  if (!r.ok) throw new Error(r.error);
  server = r.server;
  port = r.port;
});
afterEach(async () => closeServer(server));

const add = async (source: 'outside' | 'app', status: 'queued' | 'rendering' | 'done' = 'queued') => {
  const job = await fake.queue.submit({ filePath: 'C:/a.tsx', fileName: 'a.tsx', compositionId: 'a', codec: 'h264', width: 1, height: 1, fps: 30, source }, { callerName: 'x', defaultFolder: 'C:/out' });
  job.status = status;
  return job.id;
};
const cancel = (id: string) => rawRequest(port, { method: 'POST', path: `/v1/renders/${id}/cancel`, headers: { Authorization: `Bearer ${TOKEN}` } });

describe('POST /v1/renders/:id/cancel', () => {
  it.each(['queued', 'rendering'] as const)('cancels a %s outside job', async (status) => {
    const id = await add('outside', status);
    const res = await cancel(id);
    expect(res.status).toBe(200);
    expect(res.json()).toMatchObject({ job: { id, state: 'cancelled' } });
  });

  it('refuses an in-app job with 403 and the job carries on', async () => {
    const id = await add('app', 'rendering');
    const res = await cancel(id);
    expect(res.status).toBe(403);
    expect((res.json() as { error: string }).error).toContain('started in the app');
    expect(fake.queue.get(id)?.status).toBe('rendering');
  });

  it('404 for an unknown id, 409 for a finished job', async () => {
    expect((await cancel('not-a-job')).status).toBe(404);
    const id = await add('outside', 'done');
    expect((await cancel(id)).status).toBe(409);
    expect(fake.queue.get(id)?.status).toBe('done');
  });

  it('needs the token', async () => {
    const id = await add('outside');
    expect((await rawRequest(port, { method: 'POST', path: `/v1/renders/${id}/cancel` })).status).toBe(401);
    expect(fake.queue.get(id)?.status).toBe('queued');
  });
});
