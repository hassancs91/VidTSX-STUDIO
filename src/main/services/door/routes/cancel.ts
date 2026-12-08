// POST /v1/renders/:id/cancel (T32, decision D10): an outside caller cancels
// only jobs that came from outside, waiting or running. An in-app job gets
// 403 and carries on; an unknown id 404; a job that already ended 409.

import type { DoorRoute } from '../door-app';
import { sendError } from '../door-guard';
import type { DoorQueue } from '../door-queue';
import { doorJob } from '../job-view';
import { hasEnded } from '../job-wait';
import { jobOr404 } from './renders';

export function cancelRoute(deps: { queue: () => Promise<DoorQueue>; log: { info(message: string, meta?: Record<string, unknown>): void } }): DoorRoute {
  return (v1) => {
    v1.post('/renders/:id/cancel', async (req, res, next) => {
      try {
        const queue = await deps.queue();
        const job = jobOr404(queue, req, res);
        if (!job) return;
        if (job.source !== 'outside') {
          res.locals.refusal = 'in-app job';
          sendError(res, 403, 'This job was started in the app. Only jobs sent from outside can be cancelled here.');
          return;
        }
        if (hasEnded(job)) {
          sendError(res, 409, `This job has already ended (${job.status}).`);
          return;
        }
        const result = queue.cancel(job.id);
        if (!result.success) {
          deps.log.info('Door cancel refused by the queue', { jobId: job.id, reason: result.error });
          sendError(res, 409, 'This job can no longer be cancelled.');
          return;
        }
        const now = queue.get(job.id);
        res.json({ job: doorJob(now ?? job) });
      } catch (err) {
        next(err);
      }
    });
  };
}
