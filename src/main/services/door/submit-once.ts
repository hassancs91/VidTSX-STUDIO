// The door's submit, made safe to repeat (T32): one submit at a time, so two
// at once can neither both pass the waiting cap nor both use one request id.
// A known request id with the same body returns its job (no second render);
// with another body it gets 409. At most 100 outside jobs may wait (429).

import type { RenderQueueJob } from '../../../shared/ipc/types';
import { checkDoorSubmit } from './submit-check';
import { submitOutsideRender, type SubmitDeps, type SubmitOutcome } from './submit-render';
import { bodyHash, type RequestIdTable } from './request-ids';

export const MAX_WAITING_OUTSIDE = 100;

export type OnceOutcome = SubmitOutcome | { ok: true; job: RenderQueueJob; place: number | null; repeated: true };

export interface SubmitOnceDeps extends SubmitDeps {
  requests: RequestIdTable;
}

/** What one kind of submit is: how its body is checked (for the request id)
 *  and how it is queued. Renders by default; own commands (T36) are the other. */
export interface SubmitKind<D extends SubmitOnceDeps = SubmitOnceDeps> {
  check(body: unknown): { ok: true; requestId?: string } | { ok: false; field: string; error: string };
  submit(body: unknown, callerName: string, deps: D): Promise<SubmitOutcome>;
}

export const RENDER_SUBMIT: SubmitKind = {
  check: (body) => {
    const c = checkDoorSubmit(body);
    return c.ok ? { ok: true, requestId: c.value.requestId } : c;
  },
  submit: submitOutsideRender,
};

let turn: Promise<void> = Promise.resolve();

/** Runs submits one after another (each waits for the one before to end). */
async function inTurn<T>(work: () => Promise<T>): Promise<T> {
  const before = turn;
  let release = (): void => undefined;
  turn = new Promise<void>((resolve) => {
    release = resolve;
  });
  try {
    await before;
    return await work();
  } finally {
    release();
  }
}

async function submitNow<D extends SubmitOnceDeps>(body: unknown, callerName: string, deps: D, kind: SubmitKind<D>): Promise<OnceOutcome> {
  const checked = kind.check(body);
  if (!checked.ok) return { ok: false, status: 400, field: checked.field, error: checked.error };
  const requestId = checked.requestId;
  const hash = requestId ? bodyHash(body) : '';
  if (requestId) {
    const known = deps.requests.find(requestId);
    if (known) {
      if (known.bodyHash !== hash) {
        return { ok: false, status: 409, field: 'requestId', error: 'This request id was already used with a different body. Use a new id for a new render.' };
      }
      const job = deps.queue.get(known.jobId);
      if (!job) return { ok: false, status: 409, field: 'requestId', error: 'This request id made a job that has since been cleared from the queue.' };
      return { ok: true, job, place: deps.queue.waitingPlace(job.id), repeated: true };
    }
  }
  if (deps.queue.waitingOutside() >= MAX_WAITING_OUTSIDE) {
    return { ok: false, status: 429, field: 'body', error: `${MAX_WAITING_OUTSIDE} outside jobs are already waiting. Send this one again when one of them has started.` };
  }
  const outcome = await kind.submit(body, callerName, deps);
  if (outcome.ok && requestId) deps.requests.save(requestId, { bodyHash: hash, jobId: outcome.job.id });
  return outcome;
}

export function submitOnce<D extends SubmitOnceDeps>(
  body: unknown,
  callerName: string,
  deps: D,
  kind: SubmitKind<D> = RENDER_SUBMIT as unknown as SubmitKind<D>,
): Promise<OnceOutcome> {
  return inTurn(() => submitNow(body, callerName, deps, kind));
}
