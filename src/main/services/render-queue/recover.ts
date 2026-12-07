// What happens to jobs the last run left behind. A job still marked
// "rendering" was cut off when the app closed: it is marked failed with a
// plain reason. Waiting jobs stay waiting and start again.

import type { RenderQueueJob } from '../../../shared/ipc/types';

export const INTERRUPTED_MESSAGE = 'Render was interrupted when the app closed';

export interface RecoverOutcome {
  /** Jobs whose record changed and must be written back. */
  changed: RenderQueueJob[];
}

export function recoverAfterRestart(jobs: RenderQueueJob[], now: number): RecoverOutcome {
  const changed: RenderQueueJob[] = [];
  for (const job of jobs) {
    if (job.status !== 'rendering') continue;
    changed.push({ ...job, status: 'error', error: INTERRUPTED_MESSAGE, completedAt: job.completedAt ?? now });
  }
  return { changed };
}
