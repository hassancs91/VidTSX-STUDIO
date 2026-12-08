// T19 / D6: only the person at the app can force a job. This lists every
// place in the main process that calls the scheduler's startNow or names the
// Start now channel, and finds only the in-app IPC handler and its Electron
// registration: no door call (HTTP or MCP, M5), no agent tool, no flow step.
// When the door is built its calls live under src/main and are covered here.
import { readdirSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { appRenderQueuePort } from '../agents/render-queue-port';

const MAIN = path.resolve(__dirname, '../..');
const ALLOWED = new Set(['ipc/render-queue-control-handlers.ts', 'ipc/registrations/render.ts']);

function sources(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const full = path.join(dir, name);
    if (statSync(full).isDirectory()) return sources(full);
    return /\.tsx?$/.test(name) && !/\.test\.tsx?$/.test(name) ? [full] : [];
  });
}

describe('Start now is in-app only (T19)', () => {
  it('no main-process code but the in-app IPC handler can force a job', () => {
    const callers = sources(MAIN)
      .filter((file) => /\.startNow\(|RENDER_QUEUE_START_NOW|render:queue:start-now/.test(readFileSync(file, 'utf8')))
      .map((file) => path.relative(MAIN, file).split(path.sep).join('/'));
    expect(callers.filter((c) => !ALLOWED.has(c))).toEqual([]);
    expect(callers.sort()).toEqual([...ALLOWED].sort());
  });

  it('the agents\' door into the queue has no force call', () => {
    expect(Object.keys(appRenderQueuePort).sort()).toEqual(['list', 'submit', 'subscribe']);
  });
});
