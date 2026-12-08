// The door's MCP tools (T34) over real HTTP, against a fake queue, with the
// SDK's own client: the tool list, each tool, and the refusals the HTTP calls
// give (token, Origin, cancel rights, waiting cap, request ids).
import { afterEach, beforeAll, afterAll, beforeEach, describe, expect, it } from 'vitest';
import type http from 'http';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'fs';
import os from 'os';
import path from 'path';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js';
import { createDoorApp } from '../door-app';
import { closeServer, listenOnLocalhost } from '../door-listen';
import { rawRequest } from '../door-test-client';
import { fakeDoorQueue } from '../fake-door-queue';
import { memoryRequestIds } from '../request-ids';
import { doorMcpRoute } from './door-mcp-route';
import { downloadRoute } from '../routes/download';
import { DOOR_TOOL_NAMES } from './door-mcp-tools';
import { checkCommand, COMMANDS_OFF } from '../../own-command/command-gate';
import type { CommandSubmitDeps } from '../../own-command';

const TOKEN = 'm'.repeat(43);
let dir: string;
let server: http.Server;
let port: number;
let fake: ReturnType<typeof fakeDoorQueue>;
let lines: Array<Record<string, unknown>>;
const clients: Client[] = [];

beforeAll(() => {
  dir = mkdtempSync(path.join(os.tmpdir(), 'door-mcp-'));
  writeFileSync(path.join(dir, 'shot.tsx'), "export const compositionConfig = { id: 'shot', width: 320, height: 180, fps: 30, durationInFrames: 30 };\nexport default () => null;\n");
});
afterAll(() => rmSync(dir, { recursive: true, force: true }));

beforeEach(async () => {
  fake = fakeDoorQueue();
  lines = [];
  const requests = memoryRequestIds();
  const folders = async () => ({ outside: path.join(dir, 'outside'), allowed: [] });
  const log = { info: (m: string, meta?: Record<string, unknown>) => void lines.push({ m, ...meta }), warn: () => undefined };
  const app = createDoorApp({
    getToken: () => TOKEN,
    log,
    routes: [downloadRoute({ queue: async () => fake.queue })],
    rootRoutes: [
      doorMcpRoute({
        queue: async () => fake.queue,
        submit: async () => ({ queue: fake.queue, folders, requests }),
        // Own commands with the settings at their defaults: off, no folders, nothing approved.
        commands: async (): Promise<CommandSubmitDeps> => ({
          queue: fake.queue, folders, requests,
          gate: (spec) => checkCommand(spec, { settings: { enabled: () => false, folders: () => [], approvals: () => [] }, env: {} }),
          logPathFor: (id) => path.join(dir, `${id}.log`),
          now: () => 0,
        }),
        log,
        version: () => '9.9.9',
      }),
    ],
  });
  const r = await listenOnLocalhost(app, 0);
  if (!r.ok) throw new Error(r.error);
  server = r.server;
  port = r.port;
});
afterEach(async () => {
  for (const c of clients.splice(0)) await c.close().catch(() => undefined);
  await closeServer(server);
  rmSync(path.join(dir, 'outside'), { recursive: true, force: true });
});

async function connect(headers: Record<string, string> = { Authorization: `Bearer ${TOKEN}` }): Promise<Client> {
  const client = new Client({ name: 'test', version: '1.0.0' });
  await client.connect(new StreamableHTTPClientTransport(new URL(`http://127.0.0.1:${port}/mcp`), { requestInit: { headers } }));
  clients.push(client);
  return client;
}

type ToolReply = { isError?: boolean; content: Array<{ type: string; text: string }> };
const call = async (client: Client, name: string, args: Record<string, unknown>) => (await client.callTool({ name, arguments: args })) as ToolReply;
const data = <T>(r: ToolReply) => JSON.parse(r.content[0].text) as T;
const shot = () => path.join(dir, 'shot.tsx');

describe('the tool list', () => {
  it('submit_command is refused while commands are off, and queues nothing', async () => {
    const r = await call(await connect(), 'submit_command', { folder: dir, command: 'node x.mjs' });
    expect(r.isError).toBe(true);
    expect(r.content[0].text).toBe(`${COMMANDS_OFF} (field: command)`);
    expect(fake.jobs).toHaveLength(0);
  });

  it('has exactly submit, submit_command, status, wait, cancel, list and download (no Start now, no approve)', async () => {
    const client = await connect();
    const { tools } = await client.listTools();
    expect(tools.map((t) => t.name).sort()).toEqual([...DOOR_TOOL_NAMES].sort());
    expect(client.getServerVersion()).toMatchObject({ name: 'vidtsx', version: '9.9.9' });
  });
});

describe('the door checks come first', () => {
  it('refuses a wrong token, no token and a web page (Origin)', async () => {
    await expect(connect({ Authorization: 'Bearer wrong' })).rejects.toThrow();
    await expect(connect({})).rejects.toThrow();
    const init = JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'initialize', params: { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 'x', version: '1' } } });
    const headers = { 'Content-Type': 'application/json', Accept: 'application/json, text/event-stream' };
    expect((await rawRequest(port, { method: 'POST', path: '/mcp', headers, body: init })).status).toBe(401);
    expect((await rawRequest(port, { method: 'POST', path: '/mcp', headers: { ...headers, Authorization: `Bearer ${TOKEN}`, Origin: 'https://example.com' }, body: init })).status).toBe(403);
    expect((await rawRequest(port, { method: 'POST', path: '/mcp', headers: { ...headers, Authorization: `Bearer ${TOKEN}` }, body: init })).status).toBe(200);
  });

  it('answers GET and DELETE with 405 (no sessions)', async () => {
    const auth = { Authorization: `Bearer ${TOKEN}` };
    expect((await rawRequest(port, { method: 'GET', path: '/mcp', headers: auth })).status).toBe(405);
    expect((await rawRequest(port, { method: 'DELETE', path: '/mcp', headers: auth })).status).toBe(405);
  });
});

describe('submit, status, list', () => {
  it('queues an outside job named after the caller (claude-code by default)', async () => {
    const r = await call(await connect(), 'submit', { filePath: shot(), props: { title: 'Hi' } });
    expect(r.isError).toBeFalsy();
    const { job, place } = data<{ job: { id: string; state: string; source: string; callerName: string }; place: number }>(r);
    expect(job).toMatchObject({ state: 'queued', source: 'outside', callerName: 'claude-code' });
    expect(place).toBe(1);
    expect(fake.jobs[0]).toMatchObject({ inputProps: { title: 'Hi' }, source: 'outside' });
    expect(lines).toContainEqual(expect.objectContaining({ m: 'Door MCP call', tool: 'submit', caller: 'claude-code', jobId: job.id, result: 'queued' }));
    expect(JSON.stringify(lines)).not.toContain(TOKEN);

    const named = await connect({ Authorization: `Bearer ${TOKEN}`, 'X-Caller-Name': 'my-session' });
    await call(named, 'submit', { filePath: shot() });
    expect(fake.jobs[1].callerName).toBe('my-session');
  });

  it('refuses a bad submit with the HTTP call\'s plain message and queues nothing', async () => {
    const client = await connect();
    const both = await call(client, 'submit', { filePath: shot(), source: 'x' });
    expect(both.isError).toBe(true);
    expect(both.content[0].text).toContain('Send either "filePath"');
    const missing = await call(client, 'submit', { filePath: path.join(dir, 'missing.tsx') });
    expect(missing).toMatchObject({ isError: true });
    expect(missing.content[0].text).toContain('(field: filePath)');
    expect(fake.jobs).toHaveLength(0);
  });

  it('a repeated request id returns the first job; another body with it is refused', async () => {
    const client = await connect();
    const first = data<{ job: { id: string } }>(await call(client, 'submit', { filePath: shot(), requestId: 'r-1' }));
    const again = data<{ job: { id: string }; repeated: boolean }>(await call(client, 'submit', { filePath: shot(), requestId: 'r-1' }));
    expect(again).toMatchObject({ repeated: true, job: { id: first.job.id } });
    const other = await call(client, 'submit', { filePath: shot(), requestId: 'r-1', props: { n: 2 } });
    expect(other.isError).toBe(true);
    expect(other.content[0].text).toContain('already used with a different body');
    expect(fake.jobs).toHaveLength(1);
  });

  it('refuses the 101st waiting outside job', async () => {
    for (let i = 0; i < 100; i++) await fake.queue.submit({ filePath: 'C:/a.tsx', fileName: 'a.tsx', compositionId: 'a', codec: 'h264', width: 1, height: 1, fps: 30, source: 'outside' }, { callerName: 'x', defaultFolder: 'C:/out' });
    const r = await call(await connect(), 'submit', { filePath: shot() });
    expect(r.isError).toBe(true);
    expect(r.content[0].text).toContain('100 outside jobs are already waiting');
    expect(fake.jobs).toHaveLength(100);
  });

  it('status of a job, an error for an unknown id; list pages the whole queue', async () => {
    const client = await connect();
    const { job } = data<{ job: { id: string } }>(await call(client, 'submit', { filePath: shot() }));
    expect(data(await call(client, 'status', { id: job.id }))).toMatchObject({ job: { id: job.id, state: 'queued' } });
    expect(await call(client, 'status', { id: 'nope' })).toMatchObject({ isError: true, content: [{ text: 'There is no job with this id.' }] });
    expect(await call(client, 'status', { id: '../etc' })).toMatchObject({ isError: true });
    await call(client, 'submit', { filePath: shot() });
    fake.jobs[1].source = 'tsx-creator';
    const page = data<{ jobs: Array<{ source: string }>; total: number; limit: number }>(await call(client, 'list', { offset: 1, limit: 1 }));
    expect(page).toMatchObject({ total: 2, limit: 1, jobs: [{ source: 'tsx-creator' }] });
    expect(data<{ limit: number }>(await call(client, 'list', {})).limit).toBe(50);
    expect((await call(client, 'list', { limit: 101 })).isError).toBe(true);
  });
});

describe('wait and cancel', () => {
  it('wait returns when the job ends, or after the seconds asked for', async () => {
    const client = await connect();
    const { job } = data<{ job: { id: string } }>(await call(client, 'submit', { filePath: shot() }));
    const started = Date.now();
    const short = data<{ ended: boolean; job: { state: string } }>(await call(client, 'wait', { id: job.id, seconds: 1 }));
    expect(short).toMatchObject({ ended: false, job: { state: 'queued' } });
    expect(Date.now() - started).toBeGreaterThanOrEqual(900);
    expect(fake.listenerCount()).toBe(0);

    const pending = call(client, 'wait', { id: job.id });
    setTimeout(() => fake.update(job.id, { status: 'done', progress: 100 }), 100);
    expect(data(await pending)).toMatchObject({ ended: true, job: { state: 'done', progress: 100 } });
    expect(fake.listenerCount()).toBe(0);
    expect((await call(client, 'wait', { id: job.id, seconds: 61 })).isError).toBe(true);
    expect((await call(client, 'wait', { id: 'nope' })).isError).toBe(true);
  });

  it('cancels an outside job; refuses an in-app job (it carries on) and an ended one', async () => {
    const client = await connect();
    const { job } = data<{ job: { id: string } }>(await call(client, 'submit', { filePath: shot() }));
    const inApp = await fake.queue.submit({ filePath: 'C:/a.tsx', fileName: 'a.tsx', compositionId: 'a', codec: 'h264', width: 1, height: 1, fps: 30, source: 'app' }, { callerName: 'x', defaultFolder: 'C:/out' });
    inApp.status = 'rendering';
    const refused = await call(client, 'cancel', { id: inApp.id });
    expect(refused).toMatchObject({ isError: true, content: [{ text: 'This job was started in the app. Only jobs sent from outside can be cancelled here.' }] });
    expect(inApp.status).toBe('rendering');
    expect(data(await call(client, 'cancel', { id: job.id }))).toMatchObject({ job: { id: job.id, state: 'cancelled' } });
    expect((await call(client, 'cancel', { id: job.id })).content[0].text).toContain('already ended');
    expect((await call(client, 'cancel', { id: 'nope' })).content[0].text).toBe('There is no job with this id.');
  });
});

describe('download (T137)', () => {
  it('a finished job names its door address and file; the address serves the file with the token', async () => {
    const client = await connect();
    const { job } = data<{ job: { id: string } }>(await call(client, 'submit', { filePath: shot() }));
    const out = fake.jobs[0].outputPath;
    mkdirSync(path.dirname(out), { recursive: true });
    writeFileSync(out, 'video-bytes');
    fake.update(job.id, { status: 'done', progress: 100 });
    const got = data<{ downloadPath: string; localPath: string; size: number; fileName: string }>(await call(client, 'download', { id: job.id }));
    expect(got).toMatchObject({ downloadPath: `/v1/renders/${job.id}/file`, localPath: out, size: 11, fileName: path.basename(out) });
    expect(data<{ job: { download: string } }>(await call(client, 'status', { id: job.id })).job.download).toBe(got.downloadPath);
    const file = await rawRequest(port, { method: 'GET', path: got.downloadPath, headers: { Authorization: `Bearer ${TOKEN}` } });
    expect(file).toMatchObject({ status: 200, body: 'video-bytes' });
    expect((await rawRequest(port, { method: 'GET', path: got.downloadPath })).status).toBe(401);
    expect(lines).toContainEqual(expect.objectContaining({ tool: 'download', jobId: job.id, result: 'ok' }));
  });

  it('refuses an unknown or path-like id, an unfinished job and a file gone from disk', async () => {
    const client = await connect();
    expect((await call(client, 'download', { id: 'nope' })).content[0].text).toBe('There is no job with this id.');
    expect((await call(client, 'download', { id: '../../etc/passwd' })).content[0].text).toBe('There is no job with this id.');
    expect((await call(client, 'download', { id: 'C:\Windows\win.ini' })).isError).toBe(true);
    const { job } = data<{ job: { id: string; download?: string } }>(await call(client, 'submit', { filePath: shot() }));
    expect(job.download).toBeUndefined();
    const early = await call(client, 'download', { id: job.id });
    expect(early).toMatchObject({ isError: true });
    expect(early.content[0].text).toContain('has not finished (it is queued)');
    fake.update(job.id, { status: 'done', progress: 100 });
    const gone = await call(client, 'download', { id: job.id });
    expect(gone).toMatchObject({ isError: true });
    expect(gone.content[0].text).toContain('no longer on this computer');
  });
});
