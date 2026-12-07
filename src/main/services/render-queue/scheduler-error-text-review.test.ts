// Review T12 (worker 26): the scheduler stores the engine's error text on the
// row as it came, and the Queue screen shows it under "Details". An engine
// error that carries a stack trace reaches the screen with it. Expected failure
// until the fix task lands.

import { describe, expect, it, vi } from 'vitest';
import { RenderQueueScheduler, type JobStoreLike } from './scheduler';
import type { RenderQueueJob } from '../../../shared/ipc/types';

function memoryStore(): JobStoreLike {
  const rows = new Map<string, RenderQueueJob>();
  return { list: () => [...rows.values()], get: (id) => rows.get(id) ?? null, put: (j) => void rows.set(j.id, { ...j }), clearFinished: () => 0 };
}

const RAW = 'TypeError: Cannot read properties of undefined (reading \'map\')\n    at Shot (http://localhost:3100/bundle.js:120:17)\n    at renderWithHooks (http://localhost:3100/bundle.js:9:1)';

describe('a failed render on the row (review T12)', () => {
  it.fails('shows a plain message without the stack trace', async () => {
    const store = memoryStore();
    const queue = new RenderQueueScheduler({
      store,
      emit: { changed: vi.fn(), progress: vi.fn(), complete: vi.fn(), thumbnail: vi.fn() },
      run: async () => ({ success: false, error: RAW }),
      cancelEngine: () => false,
      freshOutputPath: async () => 'D:/o.mp4',
      now: () => 1,
      log: { info: vi.fn(), error: vi.fn() },
    });
    queue.submit({ id: 'j', fileName: 'a.tsx', filePath: 'D:/a.tsx', compositionId: 'A', outputPath: 'D:/a.mp4', codec: 'h264', width: 2, height: 2, fps: 30, status: 'queued', progress: 0, framesRendered: 0, totalFrames: 0, createdAt: 1 });
    await queue.idle();
    const error = store.get('j')?.error ?? '';
    expect(store.get('j')?.status).toBe('error');
    expect(error).not.toMatch(/\n\s+at /);
  });
});
