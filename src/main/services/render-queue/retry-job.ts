// Retry (T99): a failed or cancelled job made ready to run again as a fresh
// attempt with a fresh output path. A second Retry of a row already waiting or
// rendering (a double click) is refused and changes nothing.

import type { RenderQueueJob } from '../../../shared/ipc/types';
import type { JobStoreLike, QueueActionResult } from './scheduler-deps';
import { retriedRecord } from './job-records';
import { ATTACHED_NO_RETRY } from './attached-jobs';

export const NOT_FOUND = 'This render is no longer in the queue.';

export interface RetryTargets {
  store: JobStoreLike;
  freshOutputPath(job: RenderQueueJob): Promise<string>;
  /** Rows whose Retry is between its check and its write. */
  retrying: Set<string>;
  /** The engine for this id is still running (e.g. still stopping). */
  isRunning(id: string): boolean;
}

function refusal(t: RetryTargets, id: string): QueueActionResult | null {
  const job = t.store.get(id);
  if (!job) return { success: false, error: NOT_FOUND };
  // A feature's own work has no body left to run (T22/T23).
  if (job.attached) return { success: false, error: ATTACHED_NO_RETRY };
  if (t.retrying.has(id) || (job.status !== 'error' && job.status !== 'cancelled')) {
    return { success: false, error: 'Only a failed or cancelled render can be tried again.' };
  }
  if (t.isRunning(id)) return { success: false, error: 'This render is still stopping. Try again in a moment.' };
  return null;
}

/** Put the job back to waiting; success means the row changed. */
export async function retryJob(t: RetryTargets, id: string): Promise<QueueActionResult> {
  const refused = refusal(t, id);
  if (refused) return refused;
  t.retrying.add(id);
  let outputPath: string;
  try {
    outputPath = await t.freshOutputPath(t.store.get(id) as RenderQueueJob);
  } finally {
    t.retrying.delete(id);
  }
  // Read again after the wait: the row may have been cleared meanwhile.
  const job = t.store.get(id);
  if (!job) return { success: false, error: NOT_FOUND };
  t.store.put(retriedRecord(job, outputPath));
  return { success: true };
}
