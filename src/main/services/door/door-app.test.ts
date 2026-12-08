import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type http from 'http';
import { createDoorApp } from './door-app';
import { healthRoute } from './routes/health';
import { closeServer, listenOnLocalhost } from './door-listen';
import { rawRequest } from './door-test-client';

const TOKEN = 'a'.repeat(43);
let token: string | null = TOKEN;
let server: http.Server;
let port: number;
const lines: string[] = [];
const log = {
  info: (m: string, meta?: Record<string, unknown>) => lines.push(`${m} ${JSON.stringify(meta ?? {})}`),
  warn: (m: string, meta?: Record<string, unknown>) => lines.push(`${m} ${JSON.stringify(meta ?? {})}`),
};
const auth = (t = TOKEN) => ({ Authorization: `Bearer ${t}` });

beforeEach(async () => {
  token = TOKEN;
  lines.length = 0;
  const app = createDoorApp({
    getToken: () => token,
    log,
    routes: [
      healthRoute(() => '1.6.0-test'),
      (v1) => v1.post('/echo', (req, res) => res.json({ got: req.body as unknown })),
    ],
  });
  const result = await listenOnLocalhost(app, 0);
  if (!result.ok) throw new Error(result.error);
  server = result.server;
  port = result.port;
});

afterEach(async () => {
  await closeServer(server);
});

describe('the door app', () => {
  it('listens on 127.0.0.1 only', () => {
    const address = server.address();
    expect(typeof address === 'object' && address?.address).toBe('127.0.0.1');
  });

  it('answers health with the app version when the token is right', async () => {
    const res = await rawRequest(port, { path: '/v1/health', headers: auth() });
    expect(res.status).toBe(200);
    expect(res.json()).toEqual({ ok: true, version: '1.6.0-test' });
  });

  it.each([
    ['no token', {}],
    ['a wrong token', auth('b'.repeat(43))],
    ['a non-Bearer header', { Authorization: `Basic ${TOKEN}` }],
  ])('refuses %s with 401 on every call, health included', async (_label, headers) => {
    for (const path of ['/v1/health', '/v1/echo', '/v1/nothing-here', '/']) {
      const res = await rawRequest(port, { method: path === '/v1/echo' ? 'POST' : 'GET', path, headers });
      expect(res.status).toBe(401);
      expect(res.json()).toEqual({ error: expect.stringContaining('token') });
    }
  });

  it('refuses everything while no token exists', async () => {
    token = null;
    expect((await rawRequest(port, { path: '/v1/health', headers: auth() })).status).toBe(401);
  });

  it('stops the old token at once when it is replaced', async () => {
    token = 'c'.repeat(43);
    expect((await rawRequest(port, { path: '/v1/health', headers: auth() })).status).toBe(401);
    expect((await rawRequest(port, { path: '/v1/health', headers: auth('c'.repeat(43)) })).status).toBe(200);
  });

  it('refuses a request with an Origin header (a web page), even with the right token', async () => {
    const res = await rawRequest(port, { path: '/v1/health', headers: { ...auth(), Origin: 'https://evil.example' } });
    expect(res.status).toBe(403);
    const nullOrigin = await rawRequest(port, { path: '/v1/health', headers: { ...auth(), Origin: 'null' } });
    expect(nullOrigin.status).toBe(403);
  });

  it('refuses a body over 2 MB with 413, declared or streamed', async () => {
    const big = JSON.stringify({ x: 'y'.repeat(2 * 1024 * 1024 + 10) });
    const declared = await rawRequest(port, { method: 'POST', path: '/v1/echo', headers: { ...auth(), 'Content-Type': 'application/json', 'Content-Length': String(Buffer.byteLength(big)) }, body: big });
    expect(declared.status).toBe(413);
    const chunked = await rawRequest(port, { method: 'POST', path: '/v1/echo', headers: { ...auth(), 'Content-Type': 'text/plain', 'Transfer-Encoding': 'chunked' }, body: big });
    expect(chunked.status).toBe(413);
  });

  it('reads a body under 2 MB as JSON whatever its type, and refuses broken JSON with 400', async () => {
    const ok = await rawRequest(port, { method: 'POST', path: '/v1/echo', headers: { ...auth(), 'Content-Type': 'text/plain' }, body: '{"a":1}' });
    expect(ok.json()).toEqual({ got: { a: 1 } });
    const bad = await rawRequest(port, { method: 'POST', path: '/v1/echo', headers: { ...auth(), 'Content-Type': 'application/json' }, body: '{nope' });
    expect(bad.status).toBe(400);
  });

  it('answers 404 for an unknown call', async () => {
    expect((await rawRequest(port, { path: '/v1/nothing-here', headers: auth() })).status).toBe(404);
  });

  it('logs caller, call and result for each request, never the token', async () => {
    await rawRequest(port, { path: '/v1/health', headers: { ...auth(), 'X-Caller-Name': 'my-script' } });
    await rawRequest(port, { path: '/v1/health', headers: auth('d'.repeat(43)) });
    await new Promise((r) => setTimeout(r, 50));
    const all = lines.join('\n');
    expect(all).toContain('"caller":"my-script"');
    expect(all).toContain('"call":"GET /v1/health"');
    expect(all).toContain('"status":401');
    expect(all).not.toContain(TOKEN);
    expect(all).not.toContain('d'.repeat(43));
  });
});
