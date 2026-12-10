// Calls the door (the local API, release-1.6 step 5) the way an outside
// script would: plain HTTP to 127.0.0.1, the token as a Bearer header, never
// an Origin header.
import http from 'node:http';
import net from 'node:net';
import type { Page } from '@playwright/test';
import { callApi } from './app';

export interface DoorReply {
  status: number;
  headers: http.IncomingHttpHeaders;
  body: Buffer;
  json: <T = Record<string, unknown>>() => T;
}

export function doorCall(
  port: number,
  path: string,
  opts: { method?: string; token?: string; body?: unknown; headers?: Record<string, string>; timeoutMs?: number } = {},
): Promise<DoorReply> {
  return new Promise((resolve, reject) => {
    const body = opts.body === undefined ? undefined : typeof opts.body === 'string' ? opts.body : JSON.stringify(opts.body);
    const headers: Record<string, string> = { 'X-Caller-Name': 'e2e-script', ...(opts.headers ?? {}) };
    if (opts.token) headers.Authorization = `Bearer ${opts.token}`;
    if (body !== undefined) headers['Content-Type'] = 'application/json';
    const req = http.request({ host: '127.0.0.1', port, path, method: opts.method ?? (body === undefined ? 'GET' : 'POST'), headers }, (res) => {
      const chunks: Buffer[] = [];
      res.on('data', (c: Buffer) => chunks.push(c));
      res.on('end', () => {
        const buf = Buffer.concat(chunks);
        resolve({ status: res.statusCode ?? 0, headers: res.headers, body: buf, json: <T>() => JSON.parse(buf.toString('utf8')) as T });
      });
    });
    req.setTimeout(opts.timeoutMs ?? 90_000, () => req.destroy(new Error('door call timed out')));
    req.on('error', reject);
    if (body !== undefined) req.write(body);
    req.end();
  });
}

/** True when something accepts a TCP connection on the port. */
export function listening(port: number): Promise<boolean> {
  return new Promise((resolve) => {
    const req = http.request({ host: '127.0.0.1', port, path: '/', method: 'GET' }, (res) => {
      res.resume();
      resolve(true);
    });
    req.on('error', () => resolve(false));
    req.end();
  });
}

/** True when 127.0.0.1:port can be listened on right now. */
function canListen(port: number): Promise<boolean> {
  return new Promise((resolve) => {
    const server = net.createServer();
    server.once('error', () => resolve(false));
    server.listen({ host: '127.0.0.1', port, exclusive: true }, () => server.close(() => resolve(true)));
  });
}

/** A port that is free now: a random one in 47900-48899, else one the system
 *  picks. Windows can reserve whole port blocks with no listener shown
 *  (seen 2026-12-08: 44620-48715), so a random guess alone is not enough. */
export async function testPort(): Promise<number> {
  for (let i = 0; i < 20; i++) {
    const port = 47900 + Math.floor(Math.random() * 1000);
    if (await canListen(port)) return port;
  }
  return new Promise((resolve, reject) => {
    const server = net.createServer();
    server.once('error', reject);
    server.listen({ host: '127.0.0.1', port: 0 }, () => {
      const address = server.address();
      const port = typeof address === 'object' && address ? address.port : 0;
      server.close(() => resolve(port));
    });
  });
}

/** Turn the door on through Settings' IPC and read the token through Show. */
export async function openDoor(page: Page, port: number): Promise<string> {
  const on = await callApi<{ success: boolean; error?: string }>(page, 'doorSet', { port, enabled: true });
  if (!on.success) throw new Error(`door did not open: ${on.error}`);
  const shown = await callApi<{ success: boolean; token?: string }>(page, 'doorTokenShow');
  if (!shown.token) throw new Error('no token');
  return shown.token;
}
