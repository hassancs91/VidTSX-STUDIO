// T18: pause and resume the whole queue. Running jobs finish, nothing new
// starts (light jobs included), resume starts the next at once, jobs added
// while paused say "paused", and the flag survives a restart through its store.
import { describe, expect, it, vi } from 'vitest';
import { RenderQueueScheduler, type SchedulerDeps } from './scheduler';
import { memoryJobStore } from './memory-job-store';
import type { RenderJobOutcome } from './run-render-job';
import type { RenderJobKind, RenderQueueJob } from '../../../shared/ipc/types';

function job(id: string, kind: RenderJobKind = 'render'): RenderQueueJob {
  return {
    id, fileName: `${id}.tsx`, filePath: `D:/w/${id}.tsx`, compositionId: id, outputPath: `D:/out/${id}.mp4`, codec: 'h264',
    width: 100, height: 100, fps: 30, status: 'queued', progress: 0, framesRendered: 0, totalFrames: 0, createdAt: 1, kind,
  };
}

const flush = () => new Promise((r) => setTimeout(r, 0));

function harness(saved = { paused: false }, store = memoryJobStore()) {
  const pending = new Map<string, (o: RenderJobOutcome) => void>();
  const emit = { changed: vi.fn(), progress: vi.fn(), complete: vi.fn(), thumbnail: vi.fn() };
  const deps: SchedulerDeps = {
    store,
    emit,
    run: (j) => new Promise((resolve) => pending.set(j.id, resolve)),
    cancelEngine: () => true,
    freshOutputPath: async (j) => j.outputPath,
    pauseStore: { read: () => saved.paused, save: (p) => { saved.paused = p; } },
    now: () => 1,
  };
  const queue = new RenderQueueScheduler(deps);
  const finish = async (id: string) => {
    pending.get(id)?.({ success: true });
    await flush();
  };
  const status = () => Object.fromEntries(store.list().map((j) => [j.id, j.status]));
  return { queue, finish, status, emit, saved, store };
}

describe('pause and resume the queue (T18)', () => {
  it('lets the running job finish and starts nothing after it', async () => {
    const h = harness();
    h.queue.submit(job('a'));
    h.queue.submit(job('b'));
    expect(h.queue.setPaused(true)).toEqual({ success: true });
    await h.finish('a');
    expect(h.status()).toEqual({ a: 'done', b: 'queued' });
    expect(h.queue.list().find((j) => j.id === 'b')?.waitReason).toBe('paused');
  });

  it('resume starts the next job at once', () => {
    const h = harness({ paused: true });
    h.queue.submit(job('a'));
    expect(h.status()).toEqual({ a: 'queued' });
    h.queue.setPaused(false);
    expect(h.status()).toEqual({ a: 'rendering' });
    expect(h.saved.paused).toBe(false);
  });

  it('a job added while paused waits and gives "paused" as its reason; light jobs too', () => {
    const h = harness();
    h.queue.setPaused(true);
    h.queue.submit(job('r'));
    h.queue.submit(job('s', 'still'));
    expect(h.status()).toEqual({ r: 'queued', s: 'queued' });
    expect(h.queue.list().map((j) => j.waitReason)).toEqual(['paused', 'paused']);
  });

  it('is still paused after a restart (the store is read at start)', () => {
    const saved = { paused: false };
    const store = memoryJobStore();
    harness(saved, store).queue.setPaused(true);
    const again = harness(saved, store);
    again.queue.submit(job('a'));
    expect(again.queue.paused).toBe(true);
    expect(again.queue.page(0, 50)).toMatchObject({ paused: true, total: 1 });
    expect(again.status()).toEqual({ a: 'queued' });
  });

  it('tells the windows the paused state, and a repeat changes nothing', () => {
    const h = harness();
    h.queue.setPaused(true);
    expect(h.emit.changed.mock.calls.at(-1)?.[1]).toEqual({ paused: true });
    const calls = h.emit.changed.mock.calls.length;
    h.queue.setPaused(true);
    expect(h.emit.changed.mock.calls.length).toBe(calls);
  });
});
