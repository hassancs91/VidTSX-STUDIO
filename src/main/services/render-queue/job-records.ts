// How a job's row looks after a change of state: when its render ends (done,
// failed, or cancelled by the user, with the last progress it reached) and
// when it is tried again (a fresh attempt), and when a quit puts it back.

import type { RenderQueueJob } from '../../../shared/ipc/types';
import type { RenderJobOutcome } from './run-render-job';
import type { LiveProgress } from './live-progress';
import { plainRenderError } from './plain-render-error';

export function finishedRecord(
  job: RenderQueueJob,
  outcome: RenderJobOutcome,
  last: LiveProgress | undefined,
  now: number,
): RenderQueueJob {
  // A job the user cancelled stays cancelled: the engine's own "Cancelled"
  // ending must not turn it into a failure.
  const status = job.status === 'cancelled' ? 'cancelled' : outcome.success ? 'done' : 'error';
  const totalFrames = last?.totalFrames ?? job.totalFrames;
  return {
    ...job,
    status,
    progress: status === 'done' ? 100 : (last?.percent ?? job.progress),
    framesRendered: status === 'done' ? totalFrames : (last?.framesRendered ?? job.framesRendered),
    totalFrames,
    outputPath: outcome.outputPath ?? job.outputPath,
    fileSize: outcome.fileSize,
    error: status === 'error' ? plainRenderError(outcome.error) : job.error,
    message: outcome.message,
    reportPath: outcome.reportPath,
    completedAt: job.completedAt ?? now,
  };
}

/** A failed or cancelled job made ready to run again from the start (T99);
 *  approvalAskedAt set = it waits for the user's yes from that time (T138). */
export function retriedRecord(job: RenderQueueJob, outputPath: string, approvalAskedAt?: number): RenderQueueJob {
  return {
    ...job,
    status: 'queued',
    restarts: 0,
    progress: 0,
    framesRendered: 0,
    totalFrames: 0,
    error: undefined,
    message: undefined,
    reportPath: undefined,
    fileSize: undefined,
    startedAt: undefined,
    completedAt: undefined,
    outputPath,
    approvalAskedAt,
  };
}

/** A running job put back to waiting by a normal quit, to start over (T98). */
export function putBackRecord(job: RenderQueueJob): RenderQueueJob {
  return { ...job, status: 'queued', progress: 0, framesRendered: 0, startedAt: undefined, error: undefined, message: undefined };
}

/** A job the user cancelled, keeping the last progress it reached. */
export function cancelledRecord(job: RenderQueueJob, live: LiveProgress | undefined, now: number): RenderQueueJob {
  return {
    ...job,
    status: 'cancelled',
    progress: live?.percent ?? job.progress,
    framesRendered: live?.framesRendered ?? job.framesRendered,
    totalFrames: live?.totalFrames ?? job.totalFrames,
    completedAt: now,
  };
}
