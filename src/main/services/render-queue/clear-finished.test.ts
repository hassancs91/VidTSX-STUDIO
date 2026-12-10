// T97: main's queue list is the one record the Queue screen shows. After Clear
// finished (from any caller) it holds no finished render, every window is told
// the new list, and the rows stay gone when the database is opened again.

import { describe, expect, it, vi, afterEach } from 'vitest';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { openTestDb } from './sqlite-test-adapter';
import { runMigrations } from './migrations/run-migrations';
import { RenderJobStore } from './job-store';
import { RenderQueueScheduler } from './scheduler';
import type { QueueEmitter } from './queue-emitter';
import type { RenderQueueJob } from '../../../shared/ipc/types';

const dirs: string[] = [];
const dbs: { close(): void }[] = [];
afterEach(() => {
  for (const db of dbs.splice(0)) db.close();
  for (const d of dirs.splice(0)) fs.rmSync(d, { recursive: true, force: true });
});

function openStore(file: string): RenderJobStore {
  const db = openTestDb(file);
  dbs.push(db);
  runMigrations(db);
  return new RenderJobStore(db);
}

function job(id: string, status: RenderQueueJob['status']): RenderQueueJob {
  return {
    id, fileName: `${id}.tsx`, filePath: `D:/w/${id}.tsx`, compositionId: id, outputPath: `D:/out/${id}.mp4`,
    codec: 'h264', width: 100, height: 100, fps: 30, status, progress: 0, framesRendered: 0, totalFrames: 0, createdAt: 1,
  };
}

describe('Clear finished in main (T97)', () => {
  it('leaves no finished render in the list the Queue screen reads, now and after a reopen', () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'rq-clear-'));
    dirs.push(dir);
    const file = path.join(dir, 'render.db');
    const store = openStore(file);
    for (const [id, s] of [['a', 'done'], ['b', 'error'], ['c', 'cancelled'], ['d', 'queued']] as const) store.put(job(id, s));
    const emit: QueueEmitter = { changed: vi.fn(), progress: vi.fn(), complete: vi.fn(), thumbnail: vi.fn() };
    const queue = new RenderQueueScheduler({
      store,
      emit,
      run: () => new Promise(() => {}),
      cancelEngine: () => false,
      freshOutputPath: async (j) => j.outputPath,
      now: () => 1,
    });

    expect(queue.clearFinished()).toBe(3);
    expect(queue.list().map((j) => j.id)).toEqual(['d']);
    const lastBroadcast = vi.mocked(emit.changed).mock.calls.at(-1)?.[0] as RenderQueueJob[];
    expect(lastBroadcast.map((j) => j.id)).toEqual(['d']);
    expect(openStore(file).list().map((j) => j.id)).toEqual(['d']);
  });

  it('clears nothing and tells no window when nothing has finished', () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'rq-clear-'));
    dirs.push(dir);
    const store = openStore(path.join(dir, 'render.db'));
    store.put(job('d', 'queued'));
    const emit: QueueEmitter = { changed: vi.fn(), progress: vi.fn(), complete: vi.fn(), thumbnail: vi.fn() };
    const queue = new RenderQueueScheduler({
      store, emit, run: () => new Promise(() => {}), cancelEngine: () => false, freshOutputPath: async (j) => j.outputPath, now: () => 1,
    });
    expect(queue.clearFinished()).toBe(0);
    expect(emit.changed).not.toHaveBeenCalled();
  });
});
