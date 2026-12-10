// T19: Start now. A waiting job starts at once over the limit and on a paused
// queue (an outside job too), gets its share of the cores counted over
// everything now running, and running / finished / held jobs are not forced.
import { describe, expect, it, vi } from 'vitest';
import { RenderQueueScheduler, type RunSlot, type SchedulerDeps } from './scheduler';
import { memoryJobStore } from './memory-job-store';
import type { RenderJobOutcome } from './run-render-job';
import type { RenderQueueJob } from '../../../shared/ipc/types';

const GB = 1024 ** 3;
const flush = () => new Promise((r) => setTimeout(r, 0));

function job(id: string, extra: Partial<RenderQueueJob> = {}): RenderQueueJob {
  return {
    id, fileName: `${id}.tsx`, filePath: `D:/w/${id}.tsx`, compositionId: id, outputPath: `D:/out/${id}.mp4`, codec: 'h264',
    width: 100, height: 100, fps: 30, status: 'queued', progress: 0, framesRendered: 0, totalFrames: 0, createdAt: 1, ...extra,
  };
}

function harness(opts: { paused?: boolean; freeGb?: number } = {}) {
  const pending = new Map<string, { resolve(o: RenderJobOutcome): void; slot: RunSlot }>();
  const saved = { paused: opts.paused ?? false };
  const log = { info: vi.fn(), error: vi.fn() };
  const deps: SchedulerDeps = {
    store: memoryJobStore(),
    emit: { changed: vi.fn(), progress: vi.fn(), complete: vi.fn(), thumbnail: vi.fn() },
    run: (j, _s, _c, slot) => new Promise((resolve) => pending.set(j.id, { resolve, slot })),
    cancelEngine: () => true,
    freshOutputPath: async (j) => j.outputPath,
    limits: () => ({ heavyAtOnce: 1, coresFree: 2, lightAtOnce: 2, diskFloorGb: 5 }),
    totalCores: 10,
    pauseStore: { read: () => saved.paused, save: (p) => { saved.paused = p; } },
    freeSpace: opts.freeGb === undefined ? undefined : () => (opts.freeGb as number) * GB,
    later: () => undefined,
    now: () => 1,
    log,
  };
  const queue = new RenderQueueScheduler(deps);
  const statuses = () => Object.fromEntries(queue.list().map((j) => [j.id, j.status]));
  const settle = async (id: string) => {
    pending.get(id)?.resolve({ success: true });
    await flush();
  };
  return { queue, pending, statuses, settle, log };
}

describe('Start now (T19)', () => {
  it('starts the third waiting job beside the running one, over a limit of 1', async () => {
    const h = harness();
    for (const id of ['a', 'b', 'c', 'd']) h.queue.submit(job(id));
    expect(h.queue.startNow('c')).toEqual({ success: true });
    expect(h.statuses()).toEqual({ a: 'rendering', b: 'queued', c: 'rendering', d: 'queued' });
    // Over the limit: nothing else starts until both have ended.
    await h.settle('a');
    expect(h.statuses()).toMatchObject({ b: 'queued', d: 'queued' });
    await h.settle('c');
    expect(h.statuses()).toMatchObject({ b: 'rendering', d: 'queued' });
  });

  it('a forced render without pausing takes only what the running ones left (at least 1 core)', () => {
    const h = harness();
    h.queue.submit(job('a'));
    h.queue.submit(job('b'));
    h.queue.startNow('b');
    // 10 cores, 2 left free: a holds all 8 (limit 1); b gets the 1-core floor (T108).
    expect(h.pending.get('a')?.slot.coreShare).toBe(8);
    expect(h.pending.get('b')?.slot.coreShare).toBe(1);
  });

  it('works on a paused queue, and the queue stays paused', async () => {
    const h = harness({ paused: true });
    h.queue.submit(job('a'));
    h.queue.submit(job('b'));
    h.queue.startNow('b');
    expect(h.statuses()).toEqual({ a: 'queued', b: 'rendering' });
    await h.settle('b');
    expect(h.statuses()).toEqual({ a: 'queued', b: 'done' });
    expect(h.queue.paused).toBe(true);
  });

  it('works on a job an outside caller submitted', () => {
    const h = harness();
    h.queue.submit(job('a'));
    h.queue.submit(job('x', { source: 'outside', callerName: 'some-script' }));
    expect(h.queue.startNow('x')).toEqual({ success: true });
    expect(h.statuses()).toEqual({ a: 'rendering', x: 'rendering' });
  });

  it('does nothing on a job that is running or finished', async () => {
    const h = harness();
    h.queue.submit(job('a'));
    expect(h.queue.startNow('a')).toEqual({ success: true });
    await h.settle('a');
    expect(h.queue.startNow('a')).toEqual({ success: true });
    expect(h.statuses()).toEqual({ a: 'done' });
    expect(h.pending.size).toBe(1);
  });

  it('refuses a job held by a nearly full drive, and an unknown id', () => {
    const h = harness({ freeGb: 1 });
    h.queue.submit(job('a'));
    const res = h.queue.startNow('a');
    expect(res.success).toBe(false);
    expect(res.error).toContain('Drive D: is nearly full');
    expect(h.statuses()).toEqual({ a: 'queued' });
    expect(h.queue.startNow('nope')).toEqual({ success: false, error: 'This render is no longer in the queue.' });
  });

  it('logs who forced the job', () => {
    const h = harness();
    h.queue.submit(job('a'));
    h.queue.submit(job('b'));
    h.queue.startNow('b');
    expect(h.log.info).toHaveBeenCalledWith('Render job started now by the user', expect.objectContaining({ jobId: 'b' }));
  });
});
