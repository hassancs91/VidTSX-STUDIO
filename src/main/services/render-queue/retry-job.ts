// Retry (T99): a failed or cancelled job made ready to run again as a fresh
// attempt with a fresh output path. A second Retry of a row already waiting or
// rendering (a double click) is refused and changes nothing. A command job
// whose command is not approved goes back as waiting for the user's answer
// with a fresh 24 hours (T138); only the app's prompt can approve it.

import type { RenderQueueJob } from '../../../shared/ipc/types';
import type { JobStoreLike, QueueActionResult } from './scheduler-deps';
import { retriedRecord } from './job-records';
import { isNonRetryableExportError } from '../../../shared/studio/export-entry-error';
import { ATTACHED_NO_RETRY } from './attached-jobs';

export const NOT_FOUND = 'This render is no longer in the queue.';

export interface RetryTargets {
  store: JobStoreLike;
  freshOutputPath(job: RenderQueueJob): Promise<string>;
  /** True when the job must wait for the user's yes again (a command not approved). */
  needsApproval?(job: RenderQueueJob): Promise<boolean>;
  now(): number;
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
  // A Studio export whose prepared files are gone can never succeed on Retry.
  if (isNonRetryableExportError(job.error)) return { success: false, error: job.error as string };
  if (t.retrying.has(id) || (job.status !== 'error' && job.status !== 'cancelled')) {
    return { success: false, error: 'Only a failed or cancelled render can be tried again.' };
  }
  if (t.isRunning(id)) return { success: false, error: 'This render is still stopping. Try again in a moment.' };
  return null;
}

/** Whether the retried job waits for an answer. A check that fails asks (the safe side). */
async function askAgain(t: RetryTargets, job: RenderQueueJob): Promise<boolean> {
  if (!t.needsApproval) return false;
  try {
    return await t.needsApproval(job);
  } catch {
    return job.kind === 'command';
  }
}

/** Put the job back to waiting; success means the row changed. */
export async function retryJob(t: RetryTargets, id: string): Promise<QueueActionResult> {
  const refused = refusal(t, id);
  if (refused) return refused;
  t.retrying.add(id);
  let outputPath: string;
  let ask: boolean;
  try {
    const before = t.store.get(id) as RenderQueueJob;
    outputPath = await t.freshOutputPath(before);
    ask = await askAgain(t, before);
  } finally {
    t.retrying.delete(id);
  }
  // Read again after the wait: the row may have been cleared meanwhile.
  const job = t.store.get(id);
  if (!job) return { success: false, error: NOT_FOUND };
  t.store.put(retriedRecord(job, outputPath, ask ? t.now() : undefined));
  return { success: true };
}
