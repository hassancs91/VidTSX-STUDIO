// T11: what a relaunch does with the jobs the last run left behind.
import { describe, expect, it } from 'vitest';
import type { RenderQueueJob } from '../../../shared/ipc/types';
import { CLOSED_TWICE_MESSAGE, recoverAfterRestart } from './recover';

const NOW = 1_700_000_000_000;

function job(id: string, status: RenderQueueJob['status'], extra: Partial<RenderQueueJob> = {}): RenderQueueJob {
  return {
    id,
    fileName: 'a.tsx',
    filePath: 'a.tsx',
    compositionId: 'A',
    codec: 'h264',
    width: 2,
    height: 2,
    fps: 30,
    status,
    progress: 0,
    createdAt: 1,
    ...extra,
  } as RenderQueueJob;
}

describe('recoverAfterRestart', () => {
  it('leaves waiting and finished jobs as they are', () => {
    const jobs = [job('q1', 'queued'), job('q2', 'queued'), job('d', 'done'), job('e', 'error'), job('c', 'cancelled')];
    expect(recoverAfterRestart(jobs, NOW).changed).toEqual([]);
  });

  it('puts a job the app closed on back to waiting, from the start, and counts the restart', () => {
    const rendering = job('r', 'rendering', { progress: 64, framesRendered: 640, totalFrames: 1000, startedAt: NOW - 5000 });
    const [back] = recoverAfterRestart([rendering], NOW).changed;
    expect(back).toMatchObject({ id: 'r', status: 'queued', restarts: 1, progress: 0, framesRendered: 0 });
    expect(back.startedAt).toBeUndefined();
    expect(back.error).toBeUndefined();
  });

  it('marks a job failed the second time the app closes during it', () => {
    const rendering = job('r', 'rendering', { restarts: 1, progress: 30 });
    const [failed] = recoverAfterRestart([rendering], NOW).changed;
    expect(failed).toMatchObject({ status: 'error', restarts: 2, error: CLOSED_TWICE_MESSAGE, completedAt: NOW });
  });

  it('treats a missing restart count as zero (rows from before 1.6)', () => {
    const [back] = recoverAfterRestart([job('r', 'rendering', { restarts: undefined })], NOW).changed;
    expect(back.status).toBe('queued');
    expect(back.restarts).toBe(1);
  });

  it('only touches the job that was rendering', () => {
    const jobs = [job('q', 'queued'), job('r', 'rendering')];
    expect(recoverAfterRestart(jobs, NOW).changed.map((j) => j.id)).toEqual(['r']);
  });
});
