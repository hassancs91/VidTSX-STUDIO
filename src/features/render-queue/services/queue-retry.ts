import type { RenderQueueJob } from '@shared/ipc/types';

/** A row the user can send back to the queue: a failed or a cancelled render. */
export function isRetryable(job: Pick<RenderQueueJob, 'status'>): boolean {
  return job.status === 'error' || job.status === 'cancelled';
}

/**
 * The queue with one finished row reset to `queued` in place (same row, fresh
 * output path, progress and timings cleared). Returns the same array when the
 * row is missing or not retryable, so the caller can skip a re-render.
 */
export function retryJobInList(
  jobs: RenderQueueJob[],
  id: string,
  outputPath: string,
): RenderQueueJob[] {
  const target = jobs.find((j) => j.id === id);
  if (!target || !isRetryable(target)) return jobs;
  return jobs.map((j) =>
    j.id === id
      ? {
          ...j,
          status: 'queued' as const,
          progress: 0,
          framesRendered: 0,
          totalFrames: 0,
          error: undefined,
          startedAt: undefined,
          completedAt: undefined,
          outputPath,
        }
      : j,
  );
}
