// POST /v1/renders/:id/cancel (T32, decision D10): the rule itself lives in
// cancel-outside.ts (shared with the MCP cancel tool, T34).

import type { DoorRoute } from '../door-app';
import { sendError } from '../door-guard';
import type { DoorQueue } from '../door-queue';
import { doorJob } from '../job-view';
import { cancelOutsideJob } from '../cancel-outside';

export function cancelRoute(deps: { queue: () => Promise<DoorQueue>; log: { info(message: string, meta?: Record<string, unknown>): void } }): DoorRoute {
  return (v1) => {
    v1.post('/renders/:id/cancel', async (req, res, next) => {
      try {
        const id = String(req.params.id ?? '');
        res.locals.jobId = id.slice(0, 64);
        const outcome = cancelOutsideJob(await deps.queue(), id, deps.log);
        if (!outcome.ok) {
          if (outcome.refusal) res.locals.refusal = outcome.refusal;
          sendError(res, outcome.status, outcome.error);
          return;
        }
        res.json({ job: doorJob(outcome.job) });
      } catch (err) {
        next(err);
      }
    });
  };
}
