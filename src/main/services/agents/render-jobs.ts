// Driving a queued render to a filed `video` artifact (agents plan §1.5).
//
// Since release 1.6 the render queue lives in main: `render-job-follow.ts`
// follows each agent job there and calls `applyRenderJobUpdate`, and a session
// opened later is reconciled against the queue's rows
// (`render-job-reconcile.ts`). No window reports state any more.
//
// Filing is IDEMPOTENT. The output path is fixed at submit time and stored on
// the job artifact as `outputRelPath`, and a job that already has a
// `resultArtifactId` is left alone, so a repeated event never makes a second
// library entry or a second video artifact.

import fs from 'fs/promises';
import path from 'path';
import type {
  AgentArtifact,
  AgentJobRequest,
  AgentJobStatus,
  AgentRunEvent,
} from '../../../shared/types/agents';
import { ensureLibraryRoot, resolveLibraryPath } from '../library/library-paths';
import { upsertEntry } from '../library/library-store';
import { sanitizeFolder, GENERATED_FOLDER, reserveLibraryFile } from '../library/library-filing';
import { readBrand } from '../library/brand-store';
import { probeVideo } from '../frame-extractor';
import type { AgentArtifactStore } from './artifact-store';
import type { AgentSessionContext } from './session-context';
import { logEngine } from '../../../logging/log-engine';

const log = logEngine.createLogger('AgentRenderJobs');

/** MP4 is the only codec an agent render asks for; the queue agrees (§1.5). */
const RENDER_EXTENSION = '.mp4';

export const OUTPUT_MISSING = 'The render reported success but its output file is missing.';

export interface RenderJobFiling {
  /** Brand to auto-tag; a stale id degrades to untagged (video-jobs rule). */
  brandId?: string;
}

export interface RenderJobDeps {
  sessionId: string;
  store: AgentArtifactStore;
  filing: RenderJobFiling;
  emit(event: AgentRunEvent): void;
  /** Told when a job settles, so the chat can carry the note (§1.5 step 3). */
  onSettled?(note: string): void;
}

export interface RenderJobUpdate {
  artifactId: string;
  status: AgentJobStatus;
  progress?: number;
  error?: string;
}

/** Register the finished file in the library and describe it as an artifact. */
async function fileRenderOutput(
  deps: RenderJobDeps,
  jobArtifact: Extract<AgentArtifact, { kind: 'job' }>,
): Promise<AgentArtifact | null> {
  const relPath = jobArtifact.payload.outputRelPath;
  if (!relPath) return null;
  const root = await ensureLibraryRoot();
  const absPath = resolveLibraryPath(root, relPath);
  try {
    await fs.access(absPath);
  } catch {
    return null; // The queue said "done" but nothing is there — caller fails it.
  }

  // Auto-tag only a brand that still exists, so a stale default never plants a
  // dangling tag on an otherwise good file.
  const brand = deps.filing.brandId ? await readBrand(root, deps.filing.brandId) : null;
  const title = jobArtifact.title.replace(/^Render\s+—\s+/, '') || path.basename(relPath);
  await upsertEntry(root, relPath, {
    origin: 'generated',
    description: title,
    ...(brand ? { brandId: brand.id } : {}),
  });

  // Dimensions are not on the job artifact, and a probe is cheap next to the
  // render that just finished. A probe failure must not lose the artifact.
  let probe: { duration: number; width: number; height: number } | null = null;
  try {
    probe = await probeVideo(absPath);
  } catch (err) {
    log.warn('Could not probe a rendered file', {
      relPath,
      error: err instanceof Error ? err.message : String(err),
    });
  }

  return deps.store.add(
    {
      kind: 'video',
      title,
      payload: {
        relPath,
        durationSeconds: probe?.duration ?? 0,
        ...(probe ? { width: probe.width, height: probe.height } : {}),
      },
    },
    jobArtifact.producer,
  );
}

/**
 * Fold one reported state change into the session's artifacts. Safe to call
 * repeatedly: a job that already has a `resultArtifactId` is left alone.
 */
export async function applyRenderJobUpdate(
  deps: RenderJobDeps,
  update: RenderJobUpdate,
): Promise<void> {
  const artifact = deps.store.get(update.artifactId);
  if (!artifact || artifact.kind !== 'job' || artifact.payload.job !== 'render') return;
  if (artifact.payload.resultArtifactId) return;

  // A cancel reports TWICE. `RenderQueueContext.cancelJob` marks the row
  // cancelled and asks main to stop the render; main then reports the render's
  // own completion, which failed — with "renderMedia() got cancelled" as its
  // reason. Both reach here, and without this the second one wins, so a render
  // the user deliberately stopped ends up labelled Failed with what reads like
  // an error. The user's act is the true cause, so it stands. `failed` is the
  // only status refused, which leaves a queue RETRY (cancelled or failed →
  // pending → running → done) working: the follower keeps watching a failed or
  // cancelled row for exactly that (T94).
  if (artifact.payload.status === 'cancelled' && update.status === 'failed') return;

  if (update.status !== 'completed') {
    const changed =
      update.status !== artifact.payload.status || update.progress !== artifact.payload.progress;
    if (!changed) return;
    // A Retry on the Queue screen runs the same row again (T94): back at
    // waiting or rendering, the old failure reason no longer applies.
    const retried = (update.status === 'pending' || update.status === 'running') && artifact.payload.error;
    const updated = await deps.store.patchPayload(artifact.id, {
      status: update.status,
      ...(update.progress !== undefined ? { progress: update.progress } : {}),
      ...(update.error ? { error: update.error } : {}),
      ...(retried ? { error: undefined } : {}),
    });
    deps.emit({ sessionId: deps.sessionId, kind: 'artifact-updated', artifact: updated });
    if (update.status === 'failed' || update.status === 'cancelled') {
      deps.onSettled?.(
        `Render job ${artifact.id} ${update.status}${update.error ? `: ${update.error}` : '.'}`,
      );
    }
    return;
  }

  const video = await fileRenderOutput(deps, artifact);
  if (!video) {
    // Already recorded (a session reopened over the same done row): say it once.
    if (artifact.payload.status === 'failed' && artifact.payload.error === OUTPUT_MISSING) return;
    const updated = await deps.store.patchPayload(artifact.id, {
      status: 'failed',
      error: OUTPUT_MISSING,
    });
    deps.emit({ sessionId: deps.sessionId, kind: 'artifact-updated', artifact: updated });
    deps.onSettled?.(`Render job ${artifact.id} finished but its file is missing.`);
    return;
  }

  deps.emit({ sessionId: deps.sessionId, kind: 'artifact', artifact: video });
  const updated = await deps.store.patchPayload(artifact.id, {
    status: 'completed',
    progress: 100,
    resultArtifactId: video.id,
  });
  deps.emit({ sessionId: deps.sessionId, kind: 'artifact-updated', artifact: updated });
  deps.onSettled?.(`Render job ${artifact.id} finished: video artifact ${video.id}.`);
}

/**
 * Finish the request the render tool could only half-fill (§1.5 step 2).
 *
 * The tool knows which composition to render; only the session knows where the
 * output belongs in the library (§1.11) and which file on disk the queue should
 * be pointed at. Both are settled here, and the expected library path is
 * written onto the job artifact so a session reopened after a restart can
 * reconcile even when its queue row is gone.
 *
 * Returns null when the request names something that is not a composition —
 * a render of nothing is not worth queueing.
 */
export async function buildQueueRequest(
  ctx: AgentSessionContext,
  request: AgentJobRequest,
): Promise<AgentJobRequest | null> {
  if (request.job !== 'render') return null;
  const composition = request.compositionArtifactId
    ? ctx.store.get(request.compositionArtifactId)
    : undefined;
  if (!composition || composition.kind !== 'composition') return null;

  // A fresh name per render, so a second render of the same composition never
  // overwrites the first one's file (the flow render does the same).
  const root = await ensureLibraryRoot();
  const folder = sanitizeFolder(ctx.session.libraryFolder, GENERATED_FOLDER);
  const { relPath, absPath: outputPath } = await reserveLibraryFile(root, folder, request.outputName ?? 'render', RENDER_EXTENSION);
  await ctx.store.patchPayload(request.artifactId, { outputRelPath: relPath, compositionArtifactId: composition.id });

  return {
    ...request,
    // W7: a composition the Motion sink mirrored renders from its version file
    // in the Creator project, so the Creator's Rendered tab shows the result
    // under that version — the same code either way.
    tsxPath:
      composition.payload.motion?.versionPath ??
      path.join(ctx.workspaceDir, composition.payload.relPath),
    outputPath,
    outputFolder: folder,
  };
}
