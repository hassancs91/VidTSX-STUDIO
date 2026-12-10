// The cancel rule (T32, decision D10), shared by POST /v1/renders/:id/cancel
// and the MCP cancel tool (T34): an outside caller cancels only jobs that came
// from outside, waiting or running. In-app job: 403 (it carries on); unknown
// id: 404; a job that already ended: 409.

import type { RenderQueueJob } from '../../../shared/ipc/types';
import type { DoorQueue } from './door-queue';
import { hasEnded } from './job-wait';

export type CancelOutcome =
  | { ok: true; job: RenderQueueJob }
  | { ok: false; status: 403 | 404 | 409; error: string; refusal?: string };

export const JOB_ID = /^[A-Za-z0-9_-]{1,128}$/;
export const NO_SUCH_JOB = 'There is no job with this id.';

export function cancelOutsideJob(queue: DoorQueue, id: string, log: { info(message: string, meta?: Record<string, unknown>): void }): CancelOutcome {
  const job = JOB_ID.test(id) ? queue.get(id) : null;
  if (!job) return { ok: false, status: 404, error: NO_SUCH_JOB };
  if (job.source !== 'outside') {
    return { ok: false, status: 403, refusal: 'in-app job', error: 'This job was started in the app. Only jobs sent from outside can be cancelled here.' };
  }
  if (hasEnded(job)) return { ok: false, status: 409, error: `This job has already ended (${job.status}).` };
  const result = queue.cancel(job.id);
  if (!result.success) {
    log.info('Door cancel refused by the queue', { jobId: job.id, reason: result.error });
    return { ok: false, status: 409, error: 'This job can no longer be cancelled.' };
  }
  return { ok: true, job: queue.get(job.id) ?? job };
}
