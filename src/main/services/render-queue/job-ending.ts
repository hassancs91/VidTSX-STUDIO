// Record how a render ended (done, failed or cancelled), tell the windows and
// the render history. The row gets the plain message; the log keeps the
// engine's whole text (T100).

import type { RenderJobOutcome } from './run-render-job';
import type { LiveProgress } from './live-progress';
import { finishedRecord } from './job-records';
import type { SchedulerDeps } from './scheduler-deps';

export function recordEnding(deps: SchedulerDeps, id: string, outcome: RenderJobOutcome, last: LiveProgress | undefined): void {
  const job = deps.store.get(id);
  if (!job) return; // Cleared while it ran; nothing to record.
  const finished = finishedRecord(job, outcome, last, deps.now());
  const status = finished.status;
  deps.store.put(finished);
  if (status === 'error') deps.log?.error('Render job failed', outcome.error, { jobId: id, shown: finished.error });
  else deps.log?.info('Render job ended', { jobId: id, status });
  deps.emit.complete({
    jobId: id,
    success: status === 'done',
    outputPath: finished.outputPath,
    fileSize: finished.fileSize,
    error: status === 'error' ? finished.error : undefined,
    message: finished.message,
    reportPath: finished.reportPath,
  });
  if (status === 'done') deps.onDone?.(finished);
}
