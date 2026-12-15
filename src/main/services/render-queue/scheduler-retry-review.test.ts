// Review T12 (worker 26): retry gaps in the main-process scheduler.
// 1. A retry keeps the old restart count, so a job the app closed on twice and
//    the user retried is failed again ("the app closed twice") after ONE more
//    close.
// 2. Two retries of one row at once (a double click) both pass the checks
//    before either stores the job; the second overwrites the row the first one
//    already started, so a render that is running shows as waiting.
// Both are expected failures until their fix tasks land.

import { describe, expect, it, vi } from 'vitest';
import { RenderQueueScheduler, type JobStoreLike, type SchedulerDeps } from './scheduler';
import { memoryJobStore } from './memory-job-store';
import type { RenderJobOutcome } from './run-render-job';
import type { RenderQueueJob } from '../../../shared/ipc/types';
import type { QueueEmitter } from './queue-emitter';
import { recoverAfterRestart } from './recover';
import { STUDIO_EXPORT_ENTRY_MISSING } from '../../../shared/studio/export-entry-error';

const memoryStore = (): JobStoreLike => memoryJobStore();

function failedJob(id: string, restarts: number): RenderQueueJob {
  return {
    id,
    fileName: `${id}.tsx`,
    filePath: `D:/w/${id}.tsx`,
    compositionId: id,
    outputPath: `D:/out/${id}.mp4`,
    codec: 'h264',
    width: 100,
    height: 100,
    fps: 30,
    status: 'error',
    error: 'The app closed twice during this render',
    restarts,
    progress: 0,
    framesRendered: 0,
    totalFrames: 0,
    createdAt: 1,
  };
}

function harness() {
  const runs: string[] = [];
  const emit: QueueEmitter = { changed: vi.fn(), progress: vi.fn(), complete: vi.fn(), thumbnail: vi.fn() };
  const store = memoryStore();
  const deps: SchedulerDeps = {
    store,
    emit,
    run: (j) => {
      runs.push(j.id);
      return new Promise<RenderJobOutcome>(() => {}); // still rendering
    },
    cancelEngine: () => true,
    freshOutputPath: async (j) => {
      await new Promise((r) => setTimeout(r, 5)); // reads settings, as the real one does
      return `D:/out/${j.id}-again.mp4`;
    },
    now: () => 42,
  };
  return { queue: new RenderQueueScheduler(deps), store, runs };
}

describe('retry (review T12)', () => {
  it('a retried job starts with a clean restart count, so one later close puts it back instead of failing it', async () => {
    const { queue, store } = harness();
    store.put(failedJob('a', 2));
    expect((await queue.retry('a')).success).toBe(true);
    expect(store.get('a')?.status).toBe('rendering');
    // The app closes once during the retried render.
    const { changed } = recoverAfterRestart(store.list(), 100);
    expect(changed[0]?.status).toBe('queued');
  });

  it('two retries of one row at once start one render and the row says rendering', async () => {
    const { queue, store, runs } = harness();
    store.put(failedJob('b', 0));
    await Promise.all([queue.retry('b'), queue.retry('b')]);
    expect(runs).toEqual(['b']);
    expect(store.get('b')?.status).toBe('rendering');
  });

  it('refuses to retry a Studio export whose prepared files are gone', async () => {
    const { queue, store, runs } = harness();
    store.put({ ...failedJob('c', 0), error: STUDIO_EXPORT_ENTRY_MISSING });
    const res = await queue.retry('c');
    expect(res).toEqual({ success: false, error: STUDIO_EXPORT_ENTRY_MISSING });
    expect(runs).toEqual([]);
    expect(store.get('c')?.status).toBe('error');
  });
});
