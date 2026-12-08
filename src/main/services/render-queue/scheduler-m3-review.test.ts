// Review T21 (worker 33): two scheduler gaps in milestone M3.
// 1. "Cores to leave free" is the ceiling for all renders together (PLAN step
//    2), but a render's share is fixed when it starts: with the limit at 2 the
//    first render starts alone and keeps 6 of 6 usable cores on an 8-core PC,
//    the second gets 3, so renders together use 9.
// 2. Start now refuses a job held by the disk floor, but it reads the holds
//    the last look worked out. A drive that filled up since that look lets a
//    forced render start under the floor.
// Both are expected failures until their fix tasks land.

import { describe, expect, it, vi } from 'vitest';
import { RenderQueueScheduler, type RunSlot, type SchedulerDeps } from './scheduler';
import { memoryJobStore } from './memory-job-store';
import type { RenderJobOutcome } from './run-render-job';
import type { RenderQueueJob } from '../../../shared/ipc/types';

const GB = 1024 ** 3;

function job(id: string): RenderQueueJob {
  return {
    id, fileName: `${id}.tsx`, filePath: `D:/w/${id}.tsx`, compositionId: id, outputPath: `D:/out/${id}.mp4`,
    codec: 'h264', width: 100, height: 100, fps: 30, status: 'queued', progress: 0, framesRendered: 0, totalFrames: 0, createdAt: 1,
  };
}

function harness(opts: { heavyAtOnce: number; totalCores?: number; free?: { bytes: number } }) {
  const pending = new Map<string, { resolve(o: RenderJobOutcome): void; slot: RunSlot }>();
  const deps: SchedulerDeps = {
    store: memoryJobStore(),
    emit: { changed: vi.fn(), progress: vi.fn(), complete: vi.fn(), thumbnail: vi.fn() },
    run: (j, _sink, _c, slot) => new Promise((resolve) => pending.set(j.id, { resolve, slot })),
    cancelEngine: () => true,
    freshOutputPath: async (j) => j.outputPath,
    now: () => 1,
    limits: () => ({ heavyAtOnce: opts.heavyAtOnce, coresFree: 2, lightAtOnce: 2, diskFloorGb: 5 }),
    totalCores: opts.totalCores,
    ...(opts.free ? { freeSpace: () => opts.free!.bytes, later: () => undefined } : {}),
  };
  const queue = new RenderQueueScheduler(deps);
  return { queue, pending, row: (id: string) => queue.list().find((j) => j.id === id) };
}

describe('review T21: scheduler', () => {
  it.fails('two renders running together never get more cores than the cores left after "cores to leave free"', () => {
    // 8 cores, 2 left free: 6 usable for all renders together.
    const h = harness({ heavyAtOnce: 2, totalCores: 8 });
    h.queue.submit(job('a'));
    h.queue.submit(job('b'));
    const shares = ['a', 'b'].map((id) => h.pending.get(id)?.slot.coreShare ?? 0);
    expect(shares.every((s) => s > 0)).toBe(true);
    expect(shares[0] + shares[1]).toBeLessThanOrEqual(6);
  });

  it.fails('Start now refuses a job whose drive dropped under the floor since the last look', () => {
    const free = { bytes: 50 * GB };
    const h = harness({ heavyAtOnce: 1, free });
    h.queue.submit(job('a')); // runs
    h.queue.submit(job('b')); // waits for the limit; D: has room
    expect(h.row('b')).toMatchObject({ status: 'queued', waitReason: 'limit' });
    free.bytes = 1 * GB; // the drive fills up (the running render, another app)
    const res = h.queue.startNow('b');
    expect(res.success).toBe(false);
    expect(h.row('b')?.status).toBe('queued');
  });
});
