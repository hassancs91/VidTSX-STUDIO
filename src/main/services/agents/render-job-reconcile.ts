// Session open: settle the session's open render jobs against the queue
// (release-1.6 PLAN step 1). A render that finished, failed or was cancelled
// while the session was closed, or while the app was closed, left no event
// behind; its queue row still says what happened.

import fs from 'fs/promises';
import type { AgentArtifact } from '../../../shared/types/agents';
import type { RenderQueueJob } from '../../../shared/ipc/types';
import { ensureLibraryRoot, resolveLibraryPath } from '../library/library-paths';
import { applyRenderJobUpdate, type RenderJobDeps } from './render-jobs';
import { QUEUE_TO_JOB_STATUS, updateFromRow } from './render-job-follow';

type RenderJobArtifact = Extract<AgentArtifact, { kind: 'job' }>;

export const NEVER_QUEUED = 'The render never reached the queue.';

/** Render jobs that have not settled yet. */
export function openRenderJobs(artifacts: readonly AgentArtifact[]): RenderJobArtifact[] {
  return artifacts.filter(
    (a): a is RenderJobArtifact =>
      a.kind === 'job' &&
      a.payload.job === 'render' &&
      !a.payload.resultArtifactId &&
      a.payload.status !== 'failed' &&
      a.payload.status !== 'cancelled' &&
      a.payload.status !== 'completed',
  );
}

/** Render jobs that failed or were cancelled and never produced a video: a
 *  Retry on the Queue screen can still run them (T94). */
function retriableRenderJobs(artifacts: readonly AgentArtifact[]): RenderJobArtifact[] {
  return artifacts.filter(
    (a): a is RenderJobArtifact =>
      a.kind === 'job' &&
      a.payload.job === 'render' &&
      !a.payload.resultArtifactId &&
      (a.payload.status === 'failed' || a.payload.status === 'cancelled'),
  );
}

/** The open render job for one composition, if there is one. */
export function openRenderJobFor(
  artifacts: readonly AgentArtifact[],
  compositionArtifactId: string,
): RenderJobArtifact | undefined {
  return openRenderJobs(artifacts).find((a) => a.payload.compositionArtifactId === compositionArtifactId);
}

async function onDisk(relPath: string | undefined): Promise<boolean> {
  if (!relPath) return false;
  try {
    await fs.access(resolveLibraryPath(await ensureLibraryRoot(), relPath));
    return true;
  } catch {
    return false;
  }
}

/**
 * Fold every open render job's queue row into the session. Returns the jobs
 * whose row is still in the queue and not done, which the caller goes on
 * following — a failed or cancelled row among them, since Retry may run it.
 *
 * A failed or cancelled job whose row was retried while the session was closed
 * (or the app was) takes the row's state now: filed if it finished (T94).
 *
 * A job with no row was cleared from the queue (or never reached it): its file
 * on disk means it finished; otherwise it is marked failed with that reason,
 * so no job sits at "running" for good.
 */
export async function reconcileSessionRenderJobs(
  deps: RenderJobDeps,
  rows: readonly RenderQueueJob[],
): Promise<RenderJobArtifact[]> {
  const live: RenderJobArtifact[] = [];
  const handled = new Set<string>();
  for (const artifact of retriableRenderJobs(deps.store.list())) {
    handled.add(artifact.id);
    const row = rows.find((r) => r.id === artifact.payload.jobId);
    if (!row) continue; // Gone from the queue: nothing can run it again.
    if (row.status !== 'done') live.push(artifact);
    if (QUEUE_TO_JOB_STATUS[row.status] === artifact.payload.status) continue;
    await applyRenderJobUpdate(deps, updateFromRow(artifact.id, row));
  }
  for (const artifact of openRenderJobs(deps.store.list())) {
    if (handled.has(artifact.id)) continue;
    const row = rows.find((r) => r.id === artifact.payload.jobId);
    if (row) {
      if (row.status !== 'done') live.push(artifact);
      await applyRenderJobUpdate(deps, updateFromRow(artifact.id, row));
      continue;
    }
    if (await onDisk(artifact.payload.outputRelPath)) {
      await applyRenderJobUpdate(deps, { artifactId: artifact.id, status: 'completed' });
      continue;
    }
    const update = updateFromRow(artifact.id, undefined);
    await applyRenderJobUpdate(deps, artifact.payload.outputRelPath ? update : { ...update, error: NEVER_QUEUED });
  }
  return live;
}
