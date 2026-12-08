import { describe, expect, it, vi } from 'vitest';
import type { RenderQueueJob } from '../../../shared/ipc/types';
import { withClearedRows } from './cleared-rows';
import type { JobStoreLike } from './scheduler-deps';
import type { PositionedJob } from './job-order';

const job = (id: string, status: RenderQueueJob['status']) => ({ id, status, filePath: `${id}.tsx` }) as unknown as PositionedJob;

function fakeStore(jobs: PositionedJob[]): JobStoreLike {
  return {
    list: () => [...jobs],
    get: () => null,
    put: () => undefined,
    clearFinished: () => {
      const before = jobs.length;
      jobs.splice(0, jobs.length, ...jobs.filter((j) => j.status === 'queued' || j.status === 'rendering'));
      return before - jobs.length;
    },
    page: () => [],
    count: () => jobs.length,
    swapPositions: () => undefined,
  };
}

describe('withClearedRows', () => {
  it('tells listeners exactly which finished rows were removed', () => {
    const heard = vi.fn();
    const store = withClearedRows(fakeStore([job('a', 'done'), job('b', 'queued'), job('c', 'error'), job('d', 'cancelled')]), () => [heard], () => undefined);
    expect(store.clearFinished()).toBe(3);
    expect(heard).toHaveBeenCalledTimes(1);
    expect((heard.mock.calls[0][0] as RenderQueueJob[]).map((j) => j.id)).toEqual(['a', 'c', 'd']);
  });

  it('tells nobody when nothing was cleared, and a failing listener does not stop the clear', () => {
    const heard = vi.fn();
    const errors: unknown[] = [];
    const quiet = withClearedRows(fakeStore([job('b', 'queued')]), () => [heard], (e) => errors.push(e));
    expect(quiet.clearFinished()).toBe(0);
    expect(heard).not.toHaveBeenCalled();
    const broken = withClearedRows(fakeStore([job('a', 'done')]), () => [() => { throw new Error('boom'); }, heard], (e) => errors.push(e));
    expect(broken.clearFinished()).toBe(1);
    expect(heard).toHaveBeenCalledTimes(1);
    expect(errors).toHaveLength(1);
  });
});
