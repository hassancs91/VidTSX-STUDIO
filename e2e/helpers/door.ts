// Calls the door (the local API, release-1.6 step 5) the way an outside
// script would: plain HTTP to 127.0.0.1, the token as a Bearer header, never
// an Origin header.
import http from 'node:http';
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

/** A free-looking port for this run (the door refuses a busy one plainly anyway). */
export const testPort = (): number => 47900 + Math.floor(Math.random() * 1000);

/** Turn the door on through Settings' IPC and read the token through Show. */
export async function openDoor(page: Page, port: number): Promise<string> {
  const on = await callApi<{ success: boolean; error?: string }>(page, 'doorSet', { port, enabled: true });
  if (!on.success) throw new Error(`door did not open: ${on.error}`);
  const shown = await callApi<{ success: boolean; token?: string }>(page, 'doorTokenShow');
  if (!shown.token) throw new Error('no token');
  return shown.token;
}
