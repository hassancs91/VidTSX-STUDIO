// The app's one render queue, wired to the real engine, database and windows.
// IPC handlers, agent renders and (later) the tray and the door all go
// through here.

import { getDb, appendHistoryEntry } from '../render-queue-db';
import { cancelRender } from '../remotion-renderer';
import { cancelStudioExport } from '../studio/export-engines';
import { getOutputFolder } from '../settings';
import { defaultRenderOutputPath } from '../../../shared/render-output-path';
import type { RenderQueueJob, RenderQueueSubmitRequest } from '../../../shared/ipc/types';
import { logEngine } from '../../../logging/log-engine';
import { RenderJobStore } from './job-store';
import { RenderQueueScheduler } from './scheduler';
import { createWindowEmitter, type QueueListener } from './queue-emitter';
import { runRenderJob } from './run-render-job';
import { buildJob } from './build-job';
import { recoverAfterRestart } from './recover';

const log = logEngine.createLogger('RenderQueue');
const emitter = createWindowEmitter();
let scheduler: RenderQueueScheduler | null = null;

function recordHistory(job: RenderQueueJob): void {
  if (!job.filePath || !job.outputPath) return;
  try {
    appendHistoryEntry({
      filePath: job.filePath,
      outputPath: job.outputPath,
      completedAt: job.completedAt ?? Date.now(),
      fileName: job.fileName,
      codec: job.codec,
      width: job.width,
      height: job.height,
      scale: job.scale,
      fileSize: job.fileSize,
    });
  } catch (err) {
    log.warn('Could not add a finished render to the history', { jobId: job.id, error: err instanceof Error ? err.message : String(err) });
  }
}

export function getRenderQueue(): RenderQueueScheduler {
  if (scheduler) return scheduler;
  // Recovery runs once, before this process can start any job: run later, it
  // would mistake a render this run already started for one a dead app left.
  const store = new RenderJobStore(getDb());
  const outcome = recoverAfterRestart(store.list(), Date.now());
  for (const job of outcome.changed) store.put(job);
  if (outcome.changed.length > 0) log.info('Render queue recovered after a restart', { jobs: outcome.changed.length });
  scheduler = new RenderQueueScheduler({
    store,
    emit: emitter,
    run: (job, sink, isCancelled) => runRenderJob(job.id, job, sink, isCancelled),
    // A Studio export owns its own signal (engine + audio pass + mux).
    cancelEngine: (id) => cancelStudioExport(id) || cancelRender(id),
    freshOutputPath: async (job) => defaultRenderOutputPath(job.compositionId, await getOutputFolder(), job.codec),
    onDone: recordHistory,
    now: () => Date.now(),
    log,
  });
  return scheduler;
}

/** Hear every queue event inside main (agent renders, tray, door). */
export function subscribeRenderQueue(listener: QueueListener): () => void {
  return emitter.subscribe(listener);
}

/** Store a checked request as a new job. A known id returns the existing job
 *  instead, so a repeated submit never renders twice. */
export async function submitRenderJob(req: RenderQueueSubmitRequest): Promise<RenderQueueJob> {
  const queue = getRenderQueue();
  if (req.id) {
    const existing = queue.list().find((j) => j.id === req.id);
    if (existing) return existing;
  }
  return queue.submit(buildJob(req, await getOutputFolder(), Date.now()));
}

/** At launch: put back what a dead app left half-done (on first use of the
 *  queue), then start waiting jobs. */
export function startRenderQueue(): void {
  getRenderQueue().pump();
}
