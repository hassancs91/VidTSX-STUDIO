// GET /v1/renders/:id/file (T33) over real HTTP against a fake queue.
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import http from 'http';
import { mkdtempSync, rmSync, writeFileSync } from 'fs';
import os from 'os';
import path from 'path';
import { createDoorApp } from '../door-app';
import { closeServer, listenOnLocalhost } from '../door-listen';
import { rawRequest } from '../door-test-client';
import { fakeDoorQueue } from '../fake-door-queue';
import { contentTypeOf, downloadName, downloadRoute } from './download';

const TOKEN = 'd'.repeat(43);
const BYTES = Buffer.from(Array.from({ length: 5000 }, (_, i) => i % 251));
let dir: string;
let server: http.Server;
let port: number;
let fake: ReturnType<typeof fakeDoorQueue>;

beforeAll(() => {
  dir = mkdtempSync(path.join(os.tmpdir(), 'door-download-'));
});
afterAll(() => rmSync(dir, { recursive: true, force: true }));
beforeEach(async () => {
  fake = fakeDoorQueue();
  const app = createDoorApp({ getToken: () => TOKEN, log: { info: () => undefined, warn: () => undefined }, routes: [downloadRoute({ queue: async () => fake.queue })] });
  const r = await listenOnLocalhost(app, 0);
  if (!r.ok) throw new Error(r.error);
  server = r.server;
  port = r.port;
});
afterEach(async () => closeServer(server));

const addJob = async (status: 'queued' | 'rendering' | 'done', name = 'out.mp4') => {
  const outputPath = path.join(dir, name);
  const job = await fake.queue.submit({ filePath: 'C:/a.tsx', fileName: 'a.tsx', compositionId: 'a', codec: 'h264', width: 1, height: 1, fps: 30, source: 'outside', outputPath }, { callerName: 'x', defaultFolder: dir });
  job.status = status;
  return job;
};

/** Raw bytes of a GET (the test client reads text). */
function getBytes(p: string, headers: Record<string, string> = {}): Promise<{ status: number; headers: http.IncomingHttpHeaders; body: Buffer }> {
  return new Promise((resolve, reject) => {
    http
      .get({ host: '127.0.0.1', port, path: p, headers: { Authorization: `Bearer ${TOKEN}`, ...headers } }, (res) => {
        const chunks: Buffer[] = [];
        res.on('data', (c: Buffer) => chunks.push(c));
        res.on('end', () => resolve({ status: res.statusCode ?? 0, headers: res.headers, body: Buffer.concat(chunks) }));
      })
      .on('error', reject);
  });
}

describe('GET /v1/renders/:id/file', () => {
  it('streams a finished job’s file with its type and size', async () => {
    const job = await addJob('done');
    writeFileSync(job.outputPath, BYTES);
    const res = await getBytes(`/v1/renders/${job.id}/file`);
    expect(res.status).toBe(200);
    expect(res.headers['content-type']).toBe('video/mp4');
    expect(res.headers['content-length']).toBe(String(BYTES.length));
    expect(res.headers['accept-ranges']).toBe('bytes');
    expect(res.headers['content-disposition']).toBe('attachment; filename="out.mp4"');
    expect(res.body.equals(BYTES)).toBe(true);
  });

  it('a cut-off download carries on with a Range request and completes', async () => {
    const job = await addJob('done', 'resume.webm');
    writeFileSync(job.outputPath, BYTES);
    const firstPart = BYTES.subarray(0, 1234);
    const rest = await getBytes(`/v1/renders/${job.id}/file`, { Range: 'bytes=1234-' });
    expect(rest.status).toBe(206);
    expect(rest.headers['content-range']).toBe(`bytes 1234-${BYTES.length - 1}/${BYTES.length}`);
    expect(Buffer.concat([firstPart, rest.body]).equals(BYTES)).toBe(true);
    expect(rest.headers['content-type']).toBe('video/webm');
  });

  it.each(['queued', 'rendering'] as const)('409 for a %s job', async (status) => {
    const job = await addJob(status);
    expect((await rawRequest(port, { path: `/v1/renders/${job.id}/file`, headers: { Authorization: `Bearer ${TOKEN}` } })).status).toBe(409);
  });

  it('410 with a plain message when the file was deleted', async () => {
    const job = await addJob('done', 'gone.mp4');
    const res = await rawRequest(port, { path: `/v1/renders/${job.id}/file`, headers: { Authorization: `Bearer ${TOKEN}` } });
    expect(res.status).toBe(410);
    expect((res.json() as { error: string }).error).toBe('The rendered file is no longer on this computer (it was moved or deleted).');
  });

  it.each(['not-a-job', '..%2F..%2Fetc%2Fhosts', '..%5C..%5Cwindows', 'C%3A%5Cx.mp4'])('404 for the id %s (no parameter is a path)', async (id) => {
    const res = await rawRequest(port, { path: `/v1/renders/${id}/file`, headers: { Authorization: `Bearer ${TOKEN}` } });
    expect(res.status).toBe(404);
  });

  it('a ?path= parameter is ignored: the job’s own file is served', async () => {
    const job = await addJob('done', 'own.mp4');
    writeFileSync(job.outputPath, BYTES);
    writeFileSync(path.join(dir, 'secret.txt'), 'secret');
    const res = await getBytes(`/v1/renders/${job.id}/file?path=${encodeURIComponent(path.join(dir, 'secret.txt'))}`);
    expect(res.body.equals(BYTES)).toBe(true);
  });

  it('needs the token', async () => {
    const job = await addJob('done');
    expect((await rawRequest(port, { path: `/v1/renders/${job.id}/file` })).status).toBe(401);
  });
});

describe('helpers', () => {
  it('types by extension and a safe header name', () => {
    expect(contentTypeOf('a.MOV')).toBe('video/quicktime');
    expect(contentTypeOf('a.gif')).toBe('image/gif');
    expect(contentTypeOf('a.bin')).toBe('application/octet-stream');
    expect(downloadName('C:/v/my "clip"\r\n.mp4')).toBe('my_clip_.mp4');
  });
});
