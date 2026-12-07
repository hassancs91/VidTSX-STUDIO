// T17: priority, move up / down, the waiting reason and pages, through the
// scheduler (no Electron): a high job starts before an older normal one;
// inside a level the screen order is the start order; moving the top job up
// or a started job does nothing and is not an error; a failed reorder save
// leaves the order as it was.

import { describe, expect, it, vi } from 'vitest';
import { RenderQueueScheduler, type SchedulerDeps } from './scheduler';
import { memoryJobStore } from './memory-job-store';
import type { RenderJobOutcome } from './run-render-job';
import type { RenderQueueJob } from '../../../shared/ipc/types';

function job(id: string, priority?: number): RenderQueueJob {
  return {
    id, fileName: `${id}.tsx`, filePath: `D:/w/${id}.tsx`, compositionId: id, outputPath: `D:/out/${id}.mp4`,
    codec: 'h264', width: 100, height: 100, fps: 30, status: 'queued', progress: 0, framesRendered: 0,
    totalFrames: 0, createdAt: 1, ...(priority === undefined ? {} : { priority }),
  };
}

const flush = () => new Promise((r) => setTimeout(r, 0));

function harness(options: { failSwap?: boolean } = {}) {
  const pending = new Map<string, (o: RenderJobOutcome) => void>();
  const store = memoryJobStore(options);
  const deps: SchedulerDeps = {
    store,
    emit: { changed: vi.fn(), progress: vi.fn(), complete: vi.fn(), thumbnail: vi.fn() },
    run: (j) => new Promise((resolve) => pending.set(j.id, resolve)),
    cancelEngine: () => true,
    freshOutputPath: async (j) => j.outputPath,
    now: () => 1,
  };
  const queue = new RenderQueueScheduler(deps);
  const finish = async (id: string) => {
    pending.get(id)?.({ success: true });
    await flush();
  };
  const waiting = () => queue.page(0, 50).jobs.filter((j) => j.status === 'queued').map((j) => j.id);
  return { queue, store, deps, finish, waiting };
}

describe('scheduler order (T17)', () => {
  it('starts a high job before a normal one that was added earlier', async () => {
    const { queue, store, finish } = harness();
    queue.submit(job('first'));
    queue.submit(job('normal'));
    queue.submit(job('low', 0));
    queue.submit(job('high', 2));
    await finish('first');
    expect(store.get('high')?.status).toBe('rendering');
    await finish('high');
    expect(store.get('normal')?.status).toBe('rendering');
    await finish('normal');
    expect(store.get('low')?.status).toBe('rendering');
  });

  it('the screen order of waiting jobs is the order they start in', async () => {
    const { queue, store, finish, waiting } = harness();
    for (const id of ['run', 'a', 'b', 'c']) queue.submit(job(id));
    queue.setPriority('c', 2);
    const order = waiting();
    expect(order).toEqual(['c', 'a', 'b']);
    const started: string[] = [];
    for (const id of ['run', ...order]) {
      await finish(id);
      const now = store.list().find((j) => j.status === 'rendering');
      if (now) started.push(now.id);
    }
    expect(started).toEqual(order);
  });

  it('moves a waiting job up and down inside its level only', () => {
    const { queue, waiting } = harness();
    for (const id of ['run', 'a', 'b', 'c']) queue.submit(job(id));
    queue.submit(job('h', 2));
    expect(waiting()).toEqual(['h', 'a', 'b', 'c']);
    expect(queue.move('c', 'up')).toEqual({ success: true });
    expect(waiting()).toEqual(['h', 'a', 'c', 'b']);
    expect(queue.move('a', 'down')).toEqual({ success: true });
    expect(waiting()).toEqual(['h', 'c', 'a', 'b']);
    // 'c' is first of the normal level: moving it up never passes the high job.
    expect(queue.move('c', 'up')).toEqual({ success: true });
    expect(waiting()).toEqual(['h', 'c', 'a', 'b']);
  });

  it('moving the top job up, the last one down, or a started job does nothing and is not an error', () => {
    const { queue, deps, waiting } = harness();
    for (const id of ['run', 'a', 'b']) queue.submit(job(id));
    const changedBefore = vi.mocked(deps.emit.changed).mock.calls.length;
    expect(queue.move('a', 'up')).toEqual({ success: true });
    expect(queue.move('b', 'down')).toEqual({ success: true });
    expect(queue.move('run', 'down')).toEqual({ success: true });
    expect(queue.setPriority('run', 2)).toEqual({ success: true });
    expect(waiting()).toEqual(['a', 'b']);
    expect(vi.mocked(deps.emit.changed).mock.calls.length).toBe(changedBefore);
  });

  it('refuses an unknown job in plain words', () => {
    const { queue } = harness();
    expect(queue.move('nope', 'up')).toEqual({ success: false, error: 'This render is no longer in the queue.' });
    expect(queue.setPriority('nope', 2).success).toBe(false);
  });

  it('a failed reorder save throws and the order stays as it was', () => {
    const { queue, waiting } = harness({ failSwap: true });
    for (const id of ['run', 'a', 'b']) queue.submit(job(id));
    expect(() => queue.move('b', 'up')).toThrow(/forced failure/);
    expect(waiting()).toEqual(['a', 'b']);
  });

  it('a waiting row says why it waits; a running row does not', () => {
    const { queue } = harness();
    queue.submit(job('run'));
    queue.submit(job('a'));
    const [run, a] = queue.page(0, 10).jobs;
    expect(run).toMatchObject({ id: 'run', status: 'rendering' });
    expect(run.waitReason).toBeUndefined();
    expect(a).toMatchObject({ id: 'a', waitReason: 'limit' });
  });

  it('pages the list and reports the whole count', () => {
    const { queue } = harness();
    for (let i = 0; i < 7; i++) queue.submit(job(`j${i}`));
    const first = queue.page(0, 3);
    const second = queue.page(3, 3);
    const third = queue.page(6, 3);
    expect(first.total).toBe(7);
    expect([...first.jobs, ...second.jobs, ...third.jobs].map((j) => j.id)).toEqual(['j0', 'j1', 'j2', 'j3', 'j4', 'j5', 'j6']);
    expect(first.jobs).toHaveLength(3);
    expect(third.jobs).toHaveLength(1);
  });
});
