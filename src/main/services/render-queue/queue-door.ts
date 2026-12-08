// The one way a feature's own Remotion work enters the render queue (T22/T23):
// media renders, the builder's stills and probes, Studio shot stills. Light to
// import (the queue service, with its windows and database, loads on first
// use), and work asked for from inside a queue job runs in that job's slot
// instead of queueing behind itself (a contact sheet's stills, a Studio
// export's own frames).

import type { AttachedSlot, AttachedSpec } from './attached-jobs';
import { currentAttachedSlot } from './attached-jobs';
import { currentJobId } from './job-context';
import type { RunInQueueOptions } from './queued-work';

export type QueuedRunner = <T>(spec: AttachedSpec, body: (slot: AttachedSlot) => Promise<T>, opts: RunInQueueOptions) => Promise<T>;

async function realRunner<T>(spec: AttachedSpec, body: (slot: AttachedSlot) => Promise<T>, opts: RunInQueueOptions): Promise<T> {
  const { runQueuedWork } = await import('./index');
  return runQueuedWork(spec, body, opts);
}

let runner: QueuedRunner = realRunner;

/** Test seam: route queued work to a fake queue (null = the real one). */
export function setQueuedRunnerForTests(next: QueuedRunner | null): void {
  runner = next ?? realRunner;
}

/** A slot for work already running inside a plain render job (no queue slot of its own). */
function insideSlot(signal: AbortSignal | undefined): AttachedSlot {
  return { signal: signal ?? new AbortController().signal, progress: () => {} };
}

/** Run `body` as a job in the queue and wait for it. */
export function runQueued<T>(spec: AttachedSpec, body: (slot: AttachedSlot) => Promise<T>, opts: RunInQueueOptions): Promise<T> {
  const outer = currentAttachedSlot();
  if (outer) return body(outer);
  if (currentJobId()) return body(insideSlot(opts.signal));
  return runner(spec, body, opts);
}

/** The caller's own stop and the queue's cancel, as one signal. */
export function eitherSignal(own: AbortSignal | undefined, slot: AbortSignal): AbortSignal {
  return own ? AbortSignal.any([own, slot]) : slot;
}
