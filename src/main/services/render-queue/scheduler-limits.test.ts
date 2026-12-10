// The scheduler with Settings › Render queue limits (T14): how many run at
// once, the race for the last free place, raising and lowering the limit, and
// each render's core share.
import { describe, expect, it, vi } from 'vitest';
import { RenderQueueScheduler, type JobStoreLike, type RunSlot, type SchedulerDeps } from './scheduler';
import { memoryJobStore } from './memory-job-store';
import type { RenderJobOutcome } from './run-render-job';
import type { RenderQueueJob } from '../../../shared/ipc/types';
import type { QueueLimits } from './queue-limits';

const memoryStore = (): JobStoreLike => memoryJobStore();

function job(id: string): RenderQueueJob {
  return {
    id, fileName: `${id}.tsx`, filePath: `D:/w/${id}.tsx`, compositionId: id, outputPath: `D:/out/${id}.mp4`,
    codec: 'h264', width: 100, height: 100, fps: 30, status: 'queued', progress: 0, framesRendered: 0, totalFrames: 0, createdAt: 1,
  };
}

const flush = () => new Promise((r) => setTimeout(r, 0));

function harness(limits: QueueLimits, totalCores = 8) {
  const pending = new Map<string, { resolve(o: RenderJobOutcome): void; slot: RunSlot }>();
  const current = { ...limits };
  const onRunningCount = vi.fn();
  const deps: SchedulerDeps = {
    store: memoryStore(),
    emit: { changed: vi.fn(), progress: vi.fn(), complete: vi.fn(), thumbnail: vi.fn() },
    run: (j, _sink, _c, slot) => new Promise((resolve) => pending.set(j.id, { resolve, slot })),
    cancelEngine: () => true,
    freshOutputPath: async (j) => j.outputPath,
    now: () => 1,
    limits: () => current,
    totalCores,
    onRunningCount,
  };
  const queue = new RenderQueueScheduler(deps);
  const statuses = () => Object.fromEntries(queue.list().map((j) => [j.id, j.status]));
  const settle = async (id: string) => {
    pending.get(id)?.resolve({ success: true });
    await flush();
  };
  return { queue, pending, current, statuses, settle, onRunningCount };
}

describe('render queue limits', () => {
  it('runs three jobs one after another with the limit at 1', async () => {
    const h = harness({ heavyAtOnce: 1, coresFree: 2, lightAtOnce: 2, diskFloorGb: 5 });
    for (const id of ['a', 'b', 'c']) h.queue.submit(job(id));
    expect(h.statuses()).toEqual({ a: 'rendering', b: 'queued', c: 'queued' });
    await h.settle('a');
    expect(h.statuses()).toEqual({ a: 'done', b: 'rendering', c: 'queued' });
    await h.settle('b');
    expect(h.statuses()).toEqual({ a: 'done', b: 'done', c: 'rendering' });
  });

  it('runs two together with the limit at 2', () => {
    const h = harness({ heavyAtOnce: 2, coresFree: 2, lightAtOnce: 2, diskFloorGb: 5 });
    for (const id of ['a', 'b', 'c']) h.queue.submit(job(id));
    expect(h.statuses()).toEqual({ a: 'rendering', b: 'rendering', c: 'queued' });
    expect(h.onRunningCount).toHaveBeenLastCalledWith(2);
  });

  it('gives exactly one of two jobs submitted at the same moment the last free place', async () => {
    const h = harness({ heavyAtOnce: 2, coresFree: 2, lightAtOnce: 2, diskFloorGb: 5 });
    h.queue.submit(job('a'));
    await Promise.all([Promise.resolve().then(() => h.queue.submit(job('b'))), Promise.resolve().then(() => h.queue.submit(job('c')))]);
    const running = Object.values(h.statuses()).filter((s) => s === 'rendering');
    expect(running).toHaveLength(2);
    expect(h.pending.size).toBe(2);
  });

  it('gives each of two renders 3 cores on an 8-core PC with 2 left free', () => {
    const h = harness({ heavyAtOnce: 2, coresFree: 2, lightAtOnce: 2, diskFloorGb: 5 }, 8);
    h.queue.submit(job('a'));
    h.queue.submit(job('b'));
    // Shared by the limit (T108): the first does not take all 6 while alone.
    expect(h.pending.get('a')?.slot.coreShare).toBe(3);
    expect(h.pending.get('b')?.slot.coreShare).toBe(3);
  });

  it('starts the next waiting job at once when the limit is raised', () => {
    const h = harness({ heavyAtOnce: 1, coresFree: 2, lightAtOnce: 2, diskFloorGb: 5 });
    for (const id of ['a', 'b', 'c']) h.queue.submit(job(id));
    h.current.heavyAtOnce = 2;
    h.queue.pump();
    expect(h.statuses()).toEqual({ a: 'rendering', b: 'rendering', c: 'queued' });
  });

  it('never stops a running job when the limit is lowered', async () => {
    const h = harness({ heavyAtOnce: 2, coresFree: 2, lightAtOnce: 2, diskFloorGb: 5 });
    for (const id of ['a', 'b', 'c']) h.queue.submit(job(id));
    h.current.heavyAtOnce = 1;
    h.queue.pump();
    expect(h.statuses()).toEqual({ a: 'rendering', b: 'rendering', c: 'queued' });
    await h.settle('a');
    // Still one over the new limit, so nothing new starts yet.
    expect(h.statuses()).toEqual({ a: 'done', b: 'rendering', c: 'queued' });
    await h.settle('b');
    expect(h.statuses().c).toBe('rendering');
    expect(h.onRunningCount).toHaveBeenLastCalledWith(1);
  });
});
