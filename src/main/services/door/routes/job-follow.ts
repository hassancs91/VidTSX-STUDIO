// GET /v1/renders/:id/wait (returns when the job ends, or after at most 60
// seconds with its current state) and GET /v1/renders/:id/events (a live
// server-sent-event stream of the job) - T31. Unknown ids get 404.

import type { DoorRoute } from '../door-app';
import { sendError } from '../door-guard';
import type { DoorQueue } from '../door-queue';
import { doorJob } from '../job-view';
import { hasEnded, waitForJob, WAIT_MAX_SECONDS } from '../job-wait';
import { openJobStream } from '../job-stream';
import { jobOr404 } from './renders';

/** ?seconds= from 1 to 60 (default 60); null when it is anything else. */
export function waitSeconds(value: unknown): number | null {
  if (value === undefined) return WAIT_MAX_SECONDS;
  if (typeof value !== 'string' || !/^\d{1,2}$/.test(value)) return null;
  const n = Number(value);
  return n >= 1 && n <= WAIT_MAX_SECONDS ? n : null;
}

export function jobFollowRoute(deps: { queue: () => Promise<DoorQueue> }): DoorRoute {
  return (v1) => {
    v1.get('/renders/:id/wait', async (req, res, next) => {
      try {
        const seconds = waitSeconds(req.query.seconds);
        if (seconds === null) {
          sendError(res, 400, `"seconds" must be a whole number from 1 to ${WAIT_MAX_SECONDS}.`);
          return;
        }
        const queue = await deps.queue();
        if (!jobOr404(queue, req, res)) return;
        const wait = waitForJob(queue, String(req.params.id), seconds * 1000);
        res.on('close', wait.stop);
        const job = await wait.result;
        if (res.writableEnded || res.destroyed) return;
        if (!job) {
          sendError(res, 404, 'The job was removed from the queue.');
          return;
        }
        res.json({ job: doorJob(job), ended: hasEnded(job) });
      } catch (err) {
        next(err);
      }
    });

    v1.get('/renders/:id/events', async (req, res, next) => {
      try {
        const queue = await deps.queue();
        if (!jobOr404(queue, req, res)) return;
        res.status(200);
        res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
        res.setHeader('Cache-Control', 'no-cache, no-transform');
        res.setHeader('Connection', 'keep-alive');
        res.setHeader('X-Accel-Buffering', 'no');
        res.flushHeaders();
        const stop = openJobStream(queue, String(req.params.id), {
          write: (chunk) => {
            if (!res.writableEnded) res.write(chunk);
          },
          end: () => {
            if (!res.writableEnded) res.end();
          },
        });
        res.on('close', stop);
      } catch (err) {
        next(err);
      }
    });
  };
}
