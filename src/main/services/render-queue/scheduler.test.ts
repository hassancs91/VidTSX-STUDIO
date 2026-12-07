// The scheduler's rules without Electron: one job at a time, the next job
// after done / failed / cancelled, cancel and retry rules, and every change
// pushed to the emitter.

import { describe, expect, it, vi } from 'vitest';
import { RenderQueueScheduler, type JobStoreLike, type SchedulerDeps } from './scheduler';
import type { RenderJobOutcome, RenderJobSink } from './run-render-job';
import type { RenderQueueJob } from '../../../shared/ipc/types';
import type { QueueEmitter } from './queue-emitter';

function memoryStore(): JobStoreLike {
  const rows = new Map<string, RenderQueueJob>();
  return {
    list: () => [...rows.values()],
    get: (id) => rows.get(id) ?? null,
    put: (job) => void rows.set(job.id, { ...job }),
    clearFinished: () => {
      let n = 0;
      for (const [id, j] of rows) if (['done', 'error', 'cancelled'].includes(j.status)) n += Number(rows.delete(id));
      return n;
    },
  };
}

function job(id: string): RenderQueueJob {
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
    status: 'queued',
    progress: 0,
    framesRendered: 0,
    totalFrames: 0,
    createdAt: 1,
  };
}

const flush = () => new Promise((r) => setTimeout(r, 0));

/** Each started job waits until the test settles it. */
function harness() {
  const pending = new Map<string, { resolve(o: RenderJobOutcome): void; sink: RenderJobSink; cancelled: () => boolean }>();
  const emit: QueueEmitter = { changed: vi.fn(), progress: vi.fn(), complete: vi.fn(), thumbnail: vi.fn() };
  const store = memoryStore();
  const deps: SchedulerDeps = {
    store,
    emit,
    run: (j, sink, cancelled) => new Promise((resolve) => pending.set(j.id, { resolve, sink, cancelled })),
    cancelEngine: vi.fn((id: string) => {
      pending.get(id)?.resolve({ success: false, error: 'Cancelled' });
      return true;
    }),
    freshOutputPath: async (j) => `D:/out/${j.id}-again.mp4`,
    onDone: vi.fn(),
    now: () => 42,
  };
  const queue = new RenderQueueScheduler(deps);
  const settle = async (id: string, outcome: RenderJobOutcome) => {
    pending.get(id)?.resolve(outcome);
    await flush();
  };
  return { queue, store, emit, deps, pending, settle };
}

const status = (store: JobStoreLike) => Object.fromEntries(store.list().map((j) => [j.id, j.status]));

describe('RenderQueueScheduler', () => {
  it('runs one job at a time and starts the next when one is done', async () => {
    const { queue, store, deps, settle } = harness();
    queue.submit(job('a'));
    queue.submit(job('b'));
    expect(status(store)).toEqual({ a: 'rendering', b: 'queued' });
    await settle('a', { success: true, outputPath: 'D:/out/a.mp4', fileSize: 10 });
    expect(status(store)).toEqual({ a: 'done', b: 'rendering' });
    expect(store.get('a')).toMatchObject({ progress: 100, fileSize: 10, completedAt: 42, startedAt: 42 });
    expect(deps.onDone).toHaveBeenCalledTimes(1);
  });

  it('shows a failure on the row and starts the next job', async () => {
    const { queue, store, emit, settle } = harness();
    queue.submit(job('a'));
    queue.submit(job('b'));
    await settle('a', { success: false, error: 'Bundling failed' });
    expect(store.get('a')).toMatchObject({ status: 'error', error: 'Bundling failed' });
    expect(store.get('b')?.status).toBe('rendering');
    expect(emit.complete).toHaveBeenCalledWith(expect.objectContaining({ jobId: 'a', success: false, error: 'Bundling failed' }));
  });

  it('a thrown engine error fails the job instead of stopping the queue', async () => {
    const { queue, store, deps } = harness();
    deps.run = vi.fn().mockRejectedValueOnce(new Error('boom')).mockResolvedValue({ success: true });
    queue.submit(job('a'));
    queue.submit(job('b'));
    await queue.idle();
    expect(status(store)).toEqual({ a: 'error', b: 'done' });
  });

  it('cancels a running job, keeps it cancelled and starts the next', async () => {
    const { queue, store, deps } = harness();
    queue.submit(job('a'));
    queue.submit(job('b'));
    expect(queue.cancel('a')).toEqual({ success: true });
    expect(deps.cancelEngine).toHaveBeenCalledWith('a');
    await flush();
    expect(store.get('a')?.status).toBe('cancelled');
    expect(store.get('b')?.status).toBe('rendering');
  });

  it('cancels a waiting job without touching the engine', () => {
    const { queue, store, deps } = harness();
    queue.submit(job('a'));
    queue.submit(job('b'));
    expect(queue.cancel('b')).toEqual({ success: true });
    expect(deps.cancelEngine).not.toHaveBeenCalled();
    expect(store.get('b')?.status).toBe('cancelled');
  });

  it('refuses to cancel a finished or unknown job with a plain message', async () => {
    const { queue, settle } = harness();
    queue.submit(job('a'));
    await settle('a', { success: true });
    expect(queue.cancel('a')).toEqual({ success: false, error: 'This render already finished, so there is nothing to cancel.' });
    expect(queue.cancel('nope')).toEqual({ success: false, error: 'This render is no longer in the queue.' });
  });

  it('retries a failed job in place with a fresh output path', async () => {
    const { queue, store, settle } = harness();
    queue.submit(job('a'));
    await settle('a', { success: false, error: 'x' });
    expect(await queue.retry('a')).toEqual({ success: true });
    expect(store.get('a')).toMatchObject({ status: 'rendering', error: undefined, outputPath: 'D:/out/a-again.mp4' });
  });

  it('refuses to retry a job that is waiting or done', async () => {
    const { queue, settle } = harness();
    queue.submit(job('a'));
    queue.submit(job('b'));
    expect((await queue.retry('b')).success).toBe(false);
    await settle('a', { success: true });
    expect((await queue.retry('a')).success).toBe(false);
  });

  it('clears finished rows only', async () => {
    const { queue, store, settle } = harness();
    queue.submit(job('a'));
    queue.submit(job('b'));
    await settle('a', { success: true });
    expect(queue.clearFinished()).toBe(1);
    expect(Object.keys(status(store))).toEqual(['b']);
  });

  it('folds live progress into the list and broadcasts each tick', () => {
    const { queue, emit, pending } = harness();
    queue.submit(job('a'));
    pending.get('a')?.sink.progress(40, 'rendering', undefined, 12, 30);
    pending.get('a')?.sink.progress(41, 'rendering');
    expect(queue.list()[0]).toMatchObject({ progress: 41, framesRendered: 12, totalFrames: 30 });
    expect(emit.progress).toHaveBeenLastCalledWith(expect.objectContaining({ jobId: 'a', percent: 41, framesRendered: 12 }));
  });

  it('stores the resolved encoder on the job', () => {
    const { queue, store, pending } = harness();
    queue.submit(job('a'));
    pending.get('a')?.sink.encoderResolved('h264_nvenc', true);
    expect(store.get('a')).toMatchObject({ encoderName: 'h264_nvenc', encoderHardwareAccelerated: true });
  });
});

describe('RenderQueueScheduler on a normal quit (T98)', () => {
  it('puts the running job back to waiting without counting a close, and starts nothing else', async () => {
    const { queue, store, deps } = harness();
    queue.submit(job('a'));
    queue.submit(job('b'));
    const stopped = await queue.stopForQuit();
    expect(stopped).toBe(1);
    expect(deps.cancelEngine).toHaveBeenCalledWith('a');
    expect(store.get('a')).toMatchObject({ status: 'queued', progress: 0 });
    expect(store.get('a')?.restarts ?? 0).toBe(0);
    expect(store.get('a')?.startedAt).toBeUndefined();
    expect(status(store)).toEqual({ a: 'queued', b: 'queued' });
    expect(deps.onDone).not.toHaveBeenCalled();
  });

  it('records no ending for a render whose engine fails as it is stopped', async () => {
    const { queue, store, emit, pending } = harness();
    queue.submit(job('a'));
    const sink = pending.get('a');
    const stop = queue.stopForQuit();
    sink?.resolve({ success: false, error: 'renderMedia() got cancelled' });
    await stop;
    expect(store.get('a')?.status).toBe('queued');
    expect(emit.complete).not.toHaveBeenCalled();
  });
});
