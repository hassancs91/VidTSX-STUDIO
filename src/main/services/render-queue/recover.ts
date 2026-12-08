// What happens to jobs the last run left behind (release-1.6 PLAN step 1).
// Waiting jobs stay waiting and start again. A job still marked "rendering"
// was cut off when the app closed: it goes back to waiting and runs again from
// the start, and its restart count goes up. The second time the app closes
// during the same job it is marked failed instead, so one bad job cannot crash
// the app on every launch.

import type { RenderQueueJob } from '../../../shared/ipc/types';
import { ATTACHED_GONE } from './attached-jobs';

export const CLOSED_TWICE_MESSAGE = 'The app closed twice during this render';
/** Closes during one job after which it is failed rather than run again. */
export const MAX_RESTARTS = 2;

export interface RecoverOutcome {
  /** Jobs whose record changed and must be written back. */
  changed: RenderQueueJob[];
}

export function recoverAfterRestart(jobs: RenderQueueJob[], now: number): RecoverOutcome {
  const changed: RenderQueueJob[] = [];
  for (const job of jobs) {
    // A feature's own work lost its body with the app (T22/T23).
    if (job.attached && (job.status === 'rendering' || job.status === 'queued')) {
      changed.push({ ...job, status: 'error', error: ATTACHED_GONE, completedAt: now });
      continue;
    }
    if (job.status !== 'rendering') continue;
    const restarts = (job.restarts ?? 0) + 1;
    if (restarts >= MAX_RESTARTS) {
      changed.push({ ...job, status: 'error', restarts, error: CLOSED_TWICE_MESSAGE, completedAt: now });
      continue;
    }
    changed.push({
      ...job,
      status: 'queued',
      restarts,
      progress: 0,
      framesRendered: 0,
      startedAt: undefined,
      error: undefined,
      message: undefined,
    });
  }
  return { changed };
}
