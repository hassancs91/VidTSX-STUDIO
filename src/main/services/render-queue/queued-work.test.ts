// T22/T23: a feature's own work run as an attached queue job, against a fake queue.

import { describe, it, expect } from 'vitest';
import type { RenderQueueJob } from '../../../shared/ipc/types';
import { runInQueue, QueueJobCancelledError, type QueuedWorkPort } from './queued-work';
import { ATTACHED_GONE, ATTACHED_NO_RETRY, cancelAttached, runAttachedJob } from './attached-jobs';
import { recoverAfterRestart } from './recover';
import { retryJob } from './retry-job';
import { memoryJobStore } from './memory-job-store';

const sink = { progress: () => {}, encoderResolved: () => {}, thumbnailReady: () => {} };

function fakeQueue() {
  const rows = new Map<string, RenderQueueJob>();
  const listeners = new Set<() => void>();
  const notify = () => listeners.forEach((l) => l());
  const port: QueuedWorkPort = {
    submit: (job) => {
      rows.set(job.id, job);
      notify();
    },
    cancel: (id) => {
      const row = rows.get(id);
      if (row) rows.set(id, { ...row, status: 'cancelled' });
      cancelAttached(id);
      notify();
    },
    get: (id) => rows.get(id) ?? null,
    subscribe: (fn) => {
      listeners.add(fn);
      return () => listeners.delete(fn);
    },
  };
  const only = () => [...rows.values()][0];
  async function run(): Promise<void> {
    const job = only();
    rows.set(job.id, { ...job, status: 'rendering' });
    const outcome = await runAttachedJob(job, sink);
    if (rows.get(job.id)?.status === 'cancelled') return notify();
    rows.set(job.id, { ...job, status: outcome.success ? 'done' : 'error', error: outcome.error });
    notify();
  }
  return { port, rows, only, run, listeners };
}

const spec = { kind: 'still' as const, label: 'stills', outputPath: 'D:\\out\\stills' };
const flow = { source: 'flow' as const, name: 'My flow', ref: 'run-1' };

describe('runInQueue (T22/T23)', () => {
  it("waits while the job waits, then resolves with the body's result; the row names its source", async () => {
    const q = fakeQueue();
    let settled = false;
    const p = runInQueue(q.port, spec, async () => 'frames', { source: flow }).then((v) => {
      settled = true;
      return v;
    });
    expect(q.only()).toMatchObject({ status: 'queued', kind: 'still', attached: true, source: 'flow', callerName: 'My flow', sourceRef: 'run-1' });
    await new Promise((r) => setTimeout(r, 10));
    expect(settled).toBe(false);
    await q.run();
    await expect(p).resolves.toBe('frames');
    expect(q.listeners.size).toBe(0);
  });

  it("a failing body rejects with the body's own error", async () => {
    const q = fakeQueue();
    const p = runInQueue(q.port, spec, async () => {
      throw new Error('Chromium crashed');
    }, { source: flow });
    await q.run();
    await expect(p).rejects.toThrow('Chromium crashed');
  });

  it('a cancel from the Queue screen (waiting or running) rejects with QueueJobCancelledError and aborts the body', async () => {
    const q = fakeQueue();
    const waiting = runInQueue(q.port, spec, async () => 1, { source: flow });
    q.port.cancel(q.only().id);
    await expect(waiting).rejects.toBeInstanceOf(QueueJobCancelledError);

    const q2 = fakeQueue();
    let aborted = false;
    const running = runInQueue(q2.port, spec, (slot) => new Promise((_, reject) => {
      slot.signal.addEventListener('abort', () => {
        aborted = true;
        reject(new Error('stopped'));
      });
    }), { source: flow });
    const ran = q2.run();
    q2.port.cancel(q2.only().id);
    await ran;
    await expect(running).rejects.toThrow('cancelled from the render queue');
    expect(aborted).toBe(true);
  });

  it("the caller's own stop cancels its job", async () => {
    const q = fakeQueue();
    const stop = new AbortController();
    const p = runInQueue(q.port, spec, async () => 1, { source: flow, signal: stop.signal });
    stop.abort();
    await expect(p).rejects.toThrow('Cancelled.');
    expect(q.only().status).toBe('cancelled');
    await expect(runInQueue(q.port, spec, async () => 1, { source: flow, signal: stop.signal })).rejects.toThrow('Cancelled.');
  });

  it('a job with no body (the app restarted) fails in plain words; after a restart it is failed, and Retry refuses it', async () => {
    const job = { ...fakeQueueJob(), id: 'gone' };
    await expect(runAttachedJob(job, sink)).resolves.toEqual({ success: false, error: ATTACHED_GONE });
    const { changed } = recoverAfterRestart([{ ...job, status: 'queued' }, { ...job, id: 'b', status: 'rendering' }], 5);
    expect(changed.map((j) => [j.status, j.error])).toEqual([['error', ATTACHED_GONE], ['error', ATTACHED_GONE]]);
    const store = memoryJobStore();
    store.put({ ...job, status: 'error' });
    const result = await retryJob({ store, freshOutputPath: async () => 'x', retrying: new Set(), isRunning: () => false, now: () => 0 }, 'gone');
    expect(result).toEqual({ success: false, error: ATTACHED_NO_RETRY });
  });
});

function fakeQueueJob(): RenderQueueJob {
  const q = fakeQueue();
  void runInQueue(q.port, spec, async () => 1, { source: flow }).catch(() => {});
  const job = q.only();
  q.port.cancel(job.id);
  return { ...job, status: 'queued' };
}
