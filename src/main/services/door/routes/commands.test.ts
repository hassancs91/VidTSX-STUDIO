// POST /v1/commands over real HTTP (T36): the status codes for each refusal,
// a queued job, and a repeated request id. Real gate, in-memory settings.
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type http from 'http';
import { mkdirSync, mkdtempSync, realpathSync, rmSync } from 'fs';
import os from 'os';
import path from 'path';
import { createDoorApp } from '../door-app';
import { closeServer, listenOnLocalhost } from '../door-listen';
import { rawRequest } from '../door-test-client';
import { fakeDoorQueue } from '../fake-door-queue';
import { memoryRequestIds } from '../request-ids';
import { commandsRoute } from './commands';
import { checkCommand } from '../../own-command/command-gate';
import { APPROVAL_NOTE } from '../job-view';
import { commandIdentity } from '../../own-command/command-identity';
import type { ApprovedCommand } from '../../own-command/own-command-settings';

const TOKEN = 'c'.repeat(43);
let dir = '';
let proj = '';
let server: http.Server;
let port: number;
let fake: ReturnType<typeof fakeDoorQueue>;
const settings = { on: false, folders: [] as string[], approvals: [] as ApprovedCommand[] };
const nodeDir = path.dirname(process.execPath);

beforeAll(() => {
  dir = mkdtempSync(path.join(os.tmpdir(), 'door-commands-'));
  proj = path.join(dir, 'proj');
  mkdirSync(proj);
});
afterAll(() => rmSync(dir, { recursive: true, force: true }));

beforeEach(async () => {
  fake = fakeDoorQueue();
  Object.assign(settings, { on: false, folders: [], approvals: [] });
  const requests = memoryRequestIds();
  const gateSettings = { enabled: () => settings.on, folders: () => settings.folders, approvals: () => settings.approvals };
  const app = createDoorApp({
    getToken: () => TOKEN,
    log: { info: () => undefined, warn: () => undefined },
    routes: [
      commandsRoute({
        submit: async () => ({
          queue: fake.queue,
          folders: async () => ({ outside: dir, allowed: [] }),
          requests,
          gate: (spec) => checkCommand(spec, { settings: gateSettings, env: { PATH: nodeDir, Path: nodeDir } }),
          logPathFor: (id) => path.join(dir, `${id}.log`),
          now: () => 5,
        }),
      }),
    ],
  });
  const r = await listenOnLocalhost(app, 0);
  if (!r.ok) throw new Error(r.error);
  server = r.server;
  port = r.port;
});
afterEach(async () => closeServer(server));

const post = (body: unknown) =>
  rawRequest(port, { method: 'POST', path: '/v1/commands', headers: { Authorization: `Bearer ${TOKEN}`, 'Content-Type': 'application/json' }, body: JSON.stringify(body) });

describe('POST /v1/commands', () => {
  it('403 while commands are off (the default), even for a listed, approved command', async () => {
    settings.folders = [proj];
    settings.approvals = [{ id: 'a', approvedAt: 1, ...commandIdentity(realpathSync.native(proj), process.execPath, ['r.mjs']) }];
    const res = await post({ folder: proj, command: 'node r.mjs' });
    expect(res.status).toBe(403);
    expect(fake.jobs).toHaveLength(0);
  });

  it('403 for a folder not on the list (the list starts empty)', async () => {
    settings.on = true;
    expect((await post({ folder: proj, command: 'node r.mjs' })).status).toBe(403);
    expect(fake.jobs).toHaveLength(0);
  });

  it('202 with the job for an approved command; the same request id returns it again', async () => {
    Object.assign(settings, { on: true, folders: [proj], approvals: [{ id: 'a', approvedAt: 1, ...commandIdentity(realpathSync.native(proj), process.execPath, ['r.mjs']) }] });
    const first = await post({ folder: proj, command: 'node r.mjs E01 && calc', requestId: 'r-1' });
    expect(first.status).toBe(202);
    const { job } = first.json() as { job: { id: string; kind: string; command: string; folder: string; state: string } };
    expect(job).toMatchObject({ kind: 'command', command: 'node r.mjs E01 && calc', folder: realpathSync.native(proj), state: 'queued' });
    expect(fake.jobs[0].command?.args).toEqual(['r.mjs', 'E01', '&&', 'calc']);
    const again = await post({ folder: proj, command: 'node r.mjs E01 && calc', requestId: 'r-1' });
    expect(again.status).toBe(200);
    expect((again.json() as { job: { id: string } }).job.id).toBe(job.id);
    expect(fake.jobs).toHaveLength(1);
  });

  it('202 for a command new for its folder: it waits for approval in the app (T37)', async () => {
    Object.assign(settings, { on: true, folders: [proj], approvals: [] });
    const res = await post({ folder: proj, command: 'node r.mjs E01' });
    expect(res.status).toBe(202);
    expect((res.json() as { job: unknown }).job).toMatchObject({ state: 'queued', waitReason: 'approval', note: APPROVAL_NOTE });
    expect(fake.jobs[0].approvalAskedAt).toEqual(expect.any(Number));
  });

  it('400 for bad input', async () => {
    settings.on = true;
    expect((await post({ folder: proj })).status).toBe(400);
    expect((await post({ folder: proj, command: 'node x', shell: true })).status).toBe(400);
  });
});
