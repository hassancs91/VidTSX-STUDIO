// The follower turns queue changes into job-artifact updates (T10): once per
// status, in order, and it stops listening when nothing is left to follow.

import { describe, expect, it, vi } from 'vitest';
import type { RenderQueueJob } from '../../../shared/ipc/types';
import {
  CANCELLED_IN_QUEUE,
  REMOVED_FROM_QUEUE,
  RenderJobFollower,
  updateFromRow,
  type RenderJobOwner,
} from './render-job-follow';
import type { RenderJobUpdate } from './render-jobs';
import type { RenderQueuePort } from './render-queue-port';

const OWNER: RenderJobOwner = { agentId: 'a', sessionId: 's', artifactId: 'job-1' };

function row(status: RenderQueueJob['status'], extra: Partial<RenderQueueJob> = {}): RenderQueueJob {
  return { id: 'j1', fileName: 'x.tsx', filePath: 'x.tsx', compositionId: 'X', codec: 'h264', width: 2, height: 2, fps: 30, status, progress: 0, createdAt: 1, ...extra } as RenderQueueJob;
}

function fakeQueue(initial: RenderQueueJob[]) {
  let jobs = initial;
  let listener: ((jobs: RenderQueueJob[]) => void) | null = null;
  const unsubscribe = vi.fn(() => {
    listener = null;
  });
  const port: RenderQueuePort = {
    submit: async () => jobs[0],
    list: async () => jobs,
    subscribe: async (fn) => {
      listener = fn;
      return unsubscribe;
    },
  };
  return {
    port,
    unsubscribe,
    set(next: RenderQueueJob[]) {
      jobs = next;
      listener?.(next);
    },
    get listening() {
      return listener !== null;
    },
  };
}

function follower(port: RenderQueuePort) {
  const applied: RenderJobUpdate[] = [];
  const errors: unknown[] = [];
  const f = new RenderJobFollower({
    port,
    apply: async (_owner, update) => {
      applied.push(update);
    },
    onError: (_id, err) => errors.push(err),
  });
  return { f, applied, errors };
}

describe('RenderJobFollower', () => {
  it('reports each status once and stops listening when the job settles', async () => {
    const q = fakeQueue([row('queued')]);
    const { f, applied } = follower(q.port);
    await f.follow('j1', OWNER);
    q.set([row('rendering', { progress: 10 })]);
    q.set([row('rendering', { progress: 50 })]); // progress alone is not a new state
    q.set([row('done', { progress: 100 })]);
    q.set([row('done', { progress: 100 })]); // a repeated event
    await f.settledFor('j1');

    expect(applied.map((u) => u.status)).toEqual(['pending', 'running', 'completed']);
    expect(f.isFollowing('j1')).toBe(false);
    expect(q.unsubscribe).toHaveBeenCalledTimes(1);
  });

  it('folds a job that already settled before it was followed', async () => {
    const q = fakeQueue([row('done', { progress: 100 })]);
    const { f, applied } = follower(q.port);
    await f.follow('j1', OWNER);
    expect(applied).toEqual([{ artifactId: 'job-1', status: 'completed', progress: 100 }]);
  });

  it('marks a failed render failed with its reason', async () => {
    const q = fakeQueue([row('rendering')]);
    const { f, applied } = follower(q.port);
    await f.follow('j1', OWNER);
    q.set([row('error', { error: 'Could not create the export folder.' })]);
    await f.settledFor('j1');
    expect(applied.at(-1)).toMatchObject({ status: 'failed', error: 'Could not create the export folder.' });
  });

  it('marks a cancelled render cancelled with a reason', async () => {
    const q = fakeQueue([row('rendering')]);
    const { f, applied } = follower(q.port);
    await f.follow('j1', OWNER);
    q.set([row('cancelled')]);
    await f.settledFor('j1');
    expect(applied.at(-1)).toMatchObject({ status: 'cancelled', error: CANCELLED_IN_QUEUE });
  });

  it('fails a job whose row was cleared before it finished', async () => {
    const q = fakeQueue([row('queued')]);
    const { f, applied } = follower(q.port);
    await f.follow('j1', OWNER);
    q.set([]);
    await f.settledFor('j1');
    expect(applied.at(-1)).toMatchObject({ status: 'failed', error: REMOVED_FROM_QUEUE });
  });

  it('keeps going after an update that could not be recorded', async () => {
    const q = fakeQueue([row('queued')]);
    const errors: unknown[] = [];
    let calls = 0;
    const f = new RenderJobFollower({
      port: q.port,
      apply: async () => {
        calls += 1;
        if (calls === 1) throw new Error('disk full');
      },
      onError: (_id, err) => errors.push(err),
    });
    await f.follow('j1', OWNER);
    q.set([row('done')]);
    await f.settledFor('j1');
    expect(errors).toHaveLength(1);
    expect(calls).toBe(2);
  });
});

describe('RenderJobFollower and a Retry from the Queue screen (T94)', () => {
  it('keeps following a failed job and reports the retried run', async () => {
    const q = fakeQueue([row('rendering')]);
    const { f, applied } = follower(q.port);
    await f.follow('j1', OWNER);
    q.set([row('error', { error: 'Bundling failed' })]);
    expect(f.isFollowing('j1')).toBe(true);
    q.set([row('queued')]);
    q.set([row('rendering')]);
    q.set([row('done', { progress: 100 })]);
    await f.settledFor('j1');
    expect(applied.map((u) => u.status)).toEqual(['running', 'failed', 'pending', 'running', 'completed']);
    expect(f.isFollowing('j1')).toBe(false);
  });

  it('stops following a cancelled job once its row is cleared, keeping its own reason', async () => {
    const q = fakeQueue([row('cancelled')]);
    const { f, applied } = follower(q.port);
    await f.follow('j1', OWNER, 'cancelled');
    expect(applied).toEqual([]);
    q.set([]);
    await f.settledFor('j1');
    expect(applied).toEqual([]);
    expect(f.isFollowing('j1')).toBe(false);
    expect(q.unsubscribe).toHaveBeenCalledTimes(1);
  });
});

describe('updateFromRow', () => {
  it('gives a failed row without a message a plain reason', () => {
    expect(updateFromRow('a', row('error'))).toMatchObject({ status: 'failed', error: 'The render failed.' });
  });
});
