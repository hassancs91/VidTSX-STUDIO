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
 * still waiting or rendering, which the caller goes on following.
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
  for (const artifact of openRenderJobs(deps.store.list())) {
    const row = rows.find((r) => r.id === artifact.payload.jobId);
    if (row) {
      const status = QUEUE_TO_JOB_STATUS[row.status];
      if (status === 'pending' || status === 'running') live.push(artifact);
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
