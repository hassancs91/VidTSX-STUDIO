// POST /v1/commands (T36): run a project's own render command as a queue job.
// Body { folder, command, outputPath?, requestId? }. 202 {job, place} when
// queued (a command new for its folder waits as "needs approval" until the
// user answers in the app, T37); 403 when commands are off or the folder is
// not allowed; 400 for bad input. Follow, cancel and download
// the job with the /v1/renders/:id calls (one job list).

import type { DoorRoute } from '../door-app';
import { callerNameOf } from '../door-request-log';
import { doorJob } from '../job-view';
import { submitOnce } from '../submit-once';
import { COMMAND_SUBMIT, type CommandSubmitDeps } from '../../own-command';

export function commandsRoute(deps: { submit: () => Promise<CommandSubmitDeps> }): DoorRoute {
  return (v1) => {
    v1.post('/commands', async (req, res, next) => {
      try {
        const outcome = await submitOnce(req.body, callerNameOf(req), await deps.submit(), COMMAND_SUBMIT);
        if (!outcome.ok) {
          res.status(outcome.status).json({ error: outcome.error, field: outcome.field });
          return;
        }
        res.locals.jobId = outcome.job.id;
        if ('repeated' in outcome) {
          res.status(200).json({ job: doorJob(outcome.job), place: outcome.place, repeated: true });
          return;
        }
        res.status(202).json({ job: doorJob(outcome.job), place: outcome.place });
      } catch (err) {
        next(err);
      }
    });
  };
}
