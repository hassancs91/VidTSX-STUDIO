// The pure order rules (T17): start order, screen order and the move plan's edges.

import { describe, expect, it } from 'vitest';
import { compareStartOrder, nextToStart, planMove, type PositionedJob } from './job-order';

function j(id: string, position: number, over: Partial<PositionedJob> = {}): PositionedJob {
  return {
    id, position, fileName: id, filePath: id, compositionId: id, outputPath: id, codec: 'h264', width: 1, height: 1,
    fps: 30, status: 'queued', progress: 0, framesRendered: 0, totalFrames: 0, createdAt: position, ...over,
  };
}

describe('job order', () => {
  it('starts by priority, then position', () => {
    const jobs = [j('n1', 1), j('low', 2, { priority: 0 }), j('n2', 3), j('high', 4, { priority: 2 })];
    expect([...jobs].sort(compareStartOrder).map((x) => x.id)).toEqual(['high', 'n1', 'n2', 'low']);
    expect(nextToStart(jobs)?.id).toBe('high');
  });

  it('a missing priority counts as normal', () => {
    expect(nextToStart([j('a', 2, { priority: 1 }), j('b', 1)])?.id).toBe('b');
  });

  it('skips jobs that are not waiting', () => {
    expect(nextToStart([j('r', 1, { status: 'rendering' }), j('d', 2, { status: 'done' })])).toBeNull();
  });

  it('plans a swap with the neighbour in the same level', () => {
    const jobs = [j('a', 1), j('h', 2, { priority: 2 }), j('b', 3), j('c', 7)];
    expect(planMove(jobs, 'c', 'up')).toEqual({ a: { id: 'c', position: 3 }, b: { id: 'b', position: 7 } });
    expect(planMove(jobs, 'a', 'down')).toEqual({ a: { id: 'a', position: 3 }, b: { id: 'b', position: 1 } });
  });

  it('plans nothing at the edges, for a started job or an unknown id', () => {
    const jobs = [j('a', 1), j('b', 2), j('r', 3, { status: 'rendering' }), j('h', 4, { priority: 2 })];
    expect(planMove(jobs, 'a', 'up')).toBeNull();
    expect(planMove(jobs, 'b', 'down')).toBeNull();
    expect(planMove(jobs, 'h', 'up')).toBeNull();
    expect(planMove(jobs, 'r', 'up')).toBeNull();
    expect(planMove(jobs, 'x', 'up')).toBeNull();
  });
});
