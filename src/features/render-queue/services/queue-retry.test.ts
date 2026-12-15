import { describe, it, expect } from 'vitest';
import type { RenderQueueJob } from '@shared/ipc/types';
import { isRetryable, retryJobInList } from './queue-retry';
import { clampPercent } from '@shared/render-percent';
import {
  STUDIO_EXPORT_CONTEXT_MISSING,
  STUDIO_EXPORT_ENTRY_MISSING,
} from '@shared/studio/export-entry-error';

function job(id: string, status: RenderQueueJob['status'], extra: Partial<RenderQueueJob> = {}): RenderQueueJob {
  return {
    id,
    status,
    compositionId: 'Comp',
    filePath: 'D:/p/comp.tsx',
    outputPath: `D:/out/${id}.mp4`,
    codec: 'h264',
    width: 1920,
    height: 1080,
    fps: 30,
    progress: 25,
    framesRendered: 60,
    totalFrames: 240,
    createdAt: 1,
    startedAt: 2,
    completedAt: 3,
    ...extra,
  } as RenderQueueJob;
}

describe('retry in the render queue (Q2)', () => {
  it('a cancelled render can be retried, like a failed one', () => {
    expect(isRetryable(job('a', 'cancelled'))).toBe(true);
    expect(isRetryable(job('b', 'error'))).toBe(true);
    // A flow's render or builder stills is started again from there (T22/T23).
    expect(isRetryable({ ...job('c', 'error'), attached: true })).toBe(false);
    // A Studio export whose prepared files are gone cannot be retried.
    expect(isRetryable(job('d', 'error', { error: STUDIO_EXPORT_ENTRY_MISSING }))).toBe(false);
    expect(isRetryable(job('e', 'error', { error: STUDIO_EXPORT_CONTEXT_MISSING }))).toBe(false);
  });

  it('queued, rendering and done rows are not retryable', () => {
    expect(isRetryable(job('a', 'queued'))).toBe(false);
    expect(isRetryable(job('b', 'rendering'))).toBe(false);
    expect(isRetryable(job('c', 'done'))).toBe(false);
  });

  it('retrying a cancelled row requeues it in place with a fresh output path', () => {
    const jobs = [job('done', 'done'), job('x', 'cancelled'), job('q', 'queued')];
    const next = retryJobInList(jobs, 'x', 'D:/out/new.mp4');
    expect(next).not.toBe(jobs);
    expect(next.map((j) => j.id)).toEqual(['done', 'x', 'q']);
    expect(next[1]).toMatchObject({
      status: 'queued',
      progress: 0,
      framesRendered: 0,
      totalFrames: 0,
      outputPath: 'D:/out/new.mp4',
    });
    expect(next[1].startedAt).toBeUndefined();
    expect(next[1].completedAt).toBeUndefined();
    expect(next[0]).toBe(jobs[0]);
  });

  it('retrying a failed row clears its error', () => {
    const next = retryJobInList([job('e', 'error', { error: 'boom' })], 'e', 'D:/out/e2.mp4');
    expect(next[0].status).toBe('queued');
    expect(next[0].error).toBeUndefined();
  });

  it('leaves the list unchanged for a missing or non-retryable row', () => {
    const jobs = [job('d', 'done'), job('r', 'rendering')];
    expect(retryJobInList(jobs, 'd', 'D:/out/n.mp4')).toBe(jobs);
    expect(retryJobInList(jobs, 'r', 'D:/out/n.mp4')).toBe(jobs);
    expect(retryJobInList(jobs, 'nope', 'D:/out/n.mp4')).toBe(jobs);
  });
});

describe('progress percent shown on a row (Q1)', () => {
  it('rounds and clamps to 0–100', () => {
    expect(clampPercent(5125)).toBe(100);
    expect(clampPercent(51.25)).toBe(51);
    expect(clampPercent(-3)).toBe(0);
    expect(clampPercent(Number.NaN)).toBe(0);
    expect(clampPercent(Number.POSITIVE_INFINITY)).toBe(0);
  });
});
