// POST /v1/renders (submit), GET /v1/renders/:id (status), GET /v1/renders
// (one page of the whole queue) - T29. Ids are random UUIDs; an unknown one
// gets 404. The submit reply's `place` is the job's place in the start order
// (1 = next), or null when it already started. Repeats and the waiting cap:
// submit-once.ts (T32).

import type { Request, Response } from 'express';
import type { DoorRoute } from '../door-app';
import { sendError } from '../door-guard';
import { callerNameOf } from '../door-request-log';
import { doorJob } from '../job-view';
import type { DoorQueue } from '../door-queue';
import { submitOnce, type SubmitOnceDeps } from '../submit-once';

export const PAGE_DEFAULT = 50;
export const PAGE_MAX = 100;

/** Reads ?offset=&limit=; null when either is not a whole number in range. */
export function pageParams(query: Request['query']): { offset: number; limit: number } | null {
  const num = (v: unknown, fallback: number) => (v === undefined ? fallback : typeof v === 'string' && /^\d{1,7}$/.test(v) ? Number(v) : NaN);
  const offset = num(query.offset, 0);
  const limit = num(query.limit, PAGE_DEFAULT);
  if (!Number.isInteger(offset) || !Number.isInteger(limit) || limit < 1 || limit > PAGE_MAX) return null;
  return { offset, limit };
}

/** The job a :id names, or a 404 already sent. */
export function jobOr404(queue: DoorQueue, req: Request, res: Response) {
  const id = String(req.params.id ?? '');
  res.locals.jobId = id.slice(0, 64);
  const job = /^[A-Za-z0-9_-]{1,128}$/.test(id) ? queue.get(id) : null;
  if (!job) sendError(res, 404, 'There is no job with this id.');
  return job;
}

export function rendersRoute(deps: { queue: () => Promise<DoorQueue>; submit: () => Promise<SubmitOnceDeps> }): DoorRoute {
  return (v1) => {
    v1.post('/renders', async (req, res, next) => {
      try {
        const outcome = await submitOnce(req.body, callerNameOf(req), await deps.submit());
        if (!outcome.ok) {
          res.status(outcome.status).json({ error: outcome.error, field: outcome.field });
          return;
        }
        res.locals.jobId = outcome.job.id;
        // A repeated request id: the job it made the first time (200, not a new 202).
        if ('repeated' in outcome) {
          res.status(200).json({ job: doorJob(outcome.job), place: outcome.place, repeated: true });
          return;
        }
        res.status(202).json({ job: doorJob(outcome.job), place: outcome.place });
      } catch (err) {
        next(err);
      }
    });

    v1.get('/renders', async (req, res, next) => {
      try {
        const params = pageParams(req.query);
        if (!params) {
          sendError(res, 400, `"offset" must be a whole number and "limit" from 1 to ${PAGE_MAX}.`);
          return;
        }
        const page = (await deps.queue()).page(params.offset, params.limit);
        res.json({ jobs: page.jobs.map(doorJob), total: page.total, offset: params.offset, limit: params.limit, paused: page.paused });
      } catch (err) {
        next(err);
      }
    });

    v1.get('/renders/:id', async (req, res, next) => {
      try {
        const job = jobOr404(await deps.queue(), req, res);
        if (job) res.json({ job: doorJob(job) });
      } catch (err) {
        next(err);
      }
    });
  };
}
