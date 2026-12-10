import { afterEach, describe, expect, it } from 'vitest';
import http from 'http';
import { closeServer, listenOnLocalhost } from './door-listen';

const open: http.Server[] = [];
afterEach(async () => {
  await Promise.all(open.splice(0).map((s) => closeServer(s)));
});

describe('listenOnLocalhost', () => {
  it('reports a busy port by number instead of throwing', async () => {
    const first = await listenOnLocalhost((_q, r) => r.end(), 0);
    if (!first.ok) throw new Error(first.error);
    open.push(first.server);
    const second = await listenOnLocalhost((_q, r) => r.end(), first.port);
    expect(second.ok).toBe(false);
    if (!second.ok) {
      expect(second.busy).toBe(true);
      expect(second.error).toContain(`Port ${first.port} is busy`);
    }
  });

  it('closes open connections when stopped', async () => {
    const started = await listenOnLocalhost((_q, res) => {
      res.writeHead(200);
      res.write('open');
    }, 0);
    if (!started.ok) throw new Error(started.error);
    const ended = new Promise<void>((resolve) => {
      http.get({ host: '127.0.0.1', port: started.port, path: '/' }, (res) => {
        res.on('data', () => undefined);
        res.on('close', () => resolve());
      });
    });
    await new Promise((r) => setTimeout(r, 100));
    await closeServer(started.server);
    await ended;
  });
});
