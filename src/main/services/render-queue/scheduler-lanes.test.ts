// T15: light jobs (stills, builder probes) run in their own lane beside the
// heavy renders. A still asked for during a render starts at once; a third
// light job waits for one of two; neither lane ever takes the other's place.

import { describe, expect, it, vi } from 'vitest';
import { RenderQueueScheduler, type SchedulerDeps, type RunSlot } from './scheduler';
import { memoryJobStore } from './memory-job-store';
import type { RenderJobOutcome } from './run-render-job';
import type { RenderJobKind, RenderQueueJob } from '../../../shared/ipc/types';
import { laneOf } from './job-lane';
import type { QueueLimits } from './queue-limits';

function job(id: string, kind: RenderJobKind = 'render'): RenderQueueJob {
  return {
    id, fileName: `${id}.tsx`, filePath: `D:/w/${id}.tsx`, compositionId: id, outputPath: `D:/out/${id}.mp4`,
    codec: 'h264', width: 100, height: 100, fps: 30, status: 'queued', progress: 0, framesRendered: 0,
    totalFrames: 0, createdAt: 1, kind,
  };
}

const flush = () => new Promise((r) => setTimeout(r, 0));

function harness(limits: QueueLimits = { heavyAtOnce: 1, coresFree: 2, lightAtOnce: 2, diskFloorGb: 5 }) {
  const pending = new Map<string, (o: RenderJobOutcome) => void>();
  const slots = new Map<string, RunSlot>();
  const store = memoryJobStore();
  const deps: SchedulerDeps = {
    store,
    emit: { changed: vi.fn(), progress: vi.fn(), complete: vi.fn(), thumbnail: vi.fn() },
    run: (j, _sink, _c, slot) => {
      slots.set(j.id, slot);
      return new Promise((resolve) => pending.set(j.id, resolve));
    },
    cancelEngine: () => true,
    freshOutputPath: async (j) => j.outputPath,
    limits: () => limits,
    totalCores: 10,
    now: () => 1,
  };
  const queue = new RenderQueueScheduler(deps);
  const finish = async (id: string) => {
    pending.get(id)?.({ success: true });
    await flush();
  };
  const status = () => Object.fromEntries(store.list().map((j) => [j.id, j.status]));
  return { queue, finish, status, slots };
}

describe('light and heavy lanes (T15)', () => {
  it('a still asked for during a render starts at once and ends while the render carries on', async () => {
    const { queue, finish, status } = harness();
    queue.submit(job('render'));
    queue.submit(job('still', 'still'));
    expect(status()).toEqual({ render: 'rendering', still: 'rendering' });
    await finish('still');
    expect(status()).toEqual({ render: 'rendering', still: 'done' });
  });

  it('a third light job waits until one of the two running light jobs ends', async () => {
    const { queue, finish, status } = harness();
    for (const id of ['s1', 's2', 's3']) queue.submit(job(id, 'still'));
    expect(status()).toEqual({ s1: 'rendering', s2: 'rendering', s3: 'queued' });
    await finish('s2');
    expect(status()).toEqual({ s1: 'rendering', s2: 'done', s3: 'rendering' });
  });

  it('a heavy job never takes a light place, and a light job never takes a heavy place', async () => {
    const { queue, finish, status } = harness({ heavyAtOnce: 1, coresFree: 2, lightAtOnce: 2, diskFloorGb: 5 });
    queue.submit(job('h1'));
    queue.submit(job('h2'));
    // Two light places are free, yet the second render waits.
    expect(status()).toEqual({ h1: 'rendering', h2: 'queued' });
    for (const id of ['s1', 's2', 's3']) queue.submit(job(id, 'still'));
    expect(status()).toMatchObject({ s1: 'rendering', s2: 'rendering', s3: 'queued', h2: 'queued' });
    // The render ends: its place goes to the waiting render, not the waiting still.
    await finish('h1');
    expect(status()).toMatchObject({ h1: 'done', h2: 'rendering', s3: 'queued' });
  });

  it('a builder probe is light; a low-resolution preview render is heavy', () => {
    expect(laneOf({ kind: 'probe' })).toBe('light');
    expect(laneOf({ kind: 'still' })).toBe('light');
    expect(laneOf({ kind: 'render' })).toBe('heavy');
    expect(laneOf({})).toBe('heavy');
  });

  it('a still takes no core share; the heavy renders keep theirs', () => {
    const { queue, slots } = harness({ heavyAtOnce: 2, coresFree: 2, lightAtOnce: 2, diskFloorGb: 5 });
    queue.submit(job('h1'));
    queue.submit(job('s1', 'still'));
    queue.submit(job('h2'));
    expect(slots.get('h1')?.coreShare).toBe(8);
    expect(slots.get('s1')?.coreShare).toBeUndefined();
    expect(slots.get('h2')?.coreShare).toBe(4);
  });
});
