// Follows agent renders in the main-process queue and folds each state change
// into the owning session (release-1.6 PLAN step 1). Before 1.6 the window
// watched the queue and reported back; now nothing outside main takes part, so
// a reloaded window or a closed session changes nothing.
//
// A job is followed from submit until it completes or its row leaves the
// queue. A failed or cancelled row is still followed: Retry on the Queue screen
// runs the same row again (same id), and that run must be filed too (T94). The
// queue keeps one id per job for its whole life, so the artifact's `jobId`
// names its row directly.

import type { AgentJobStatus } from '../../../shared/types/agents';
import type { RenderQueueJob, RenderQueueJobStatus } from '../../../shared/ipc/types';
import type { RenderJobUpdate } from './render-jobs';
import type { RenderQueuePort } from './render-queue-port';

/** Queue vocabulary → artifact vocabulary. */
export const QUEUE_TO_JOB_STATUS: Record<RenderQueueJobStatus, AgentJobStatus> = {
  queued: 'pending',
  rendering: 'running',
  done: 'completed',
  error: 'failed',
  cancelled: 'cancelled',
};

export const REMOVED_FROM_QUEUE = 'The render was removed from the queue before it finished.';
export const CANCELLED_IN_QUEUE = 'The render was cancelled.';

export interface RenderJobOwner {
  agentId: string;
  sessionId: string;
  artifactId: string;
}

export interface RenderJobFollowerDeps {
  port: RenderQueuePort;
  /** Fold one update into the owner's session (`applyRenderJobUpdate`). */
  apply(owner: RenderJobOwner, update: RenderJobUpdate): Promise<void>;
  onError(jobId: string, err: unknown): void;
}


/** The update a queue row (or its absence) means for the job artifact. */
export function updateFromRow(artifactId: string, row: RenderQueueJob | undefined): RenderJobUpdate {
  if (!row) return { artifactId, status: 'failed', error: REMOVED_FROM_QUEUE };
  const status = QUEUE_TO_JOB_STATUS[row.status];
  const error =
    status === 'failed' ? row.error || 'The render failed.' : status === 'cancelled' ? row.error || CANCELLED_IN_QUEUE : undefined;
  return {
    artifactId,
    status,
    ...(row.progress !== undefined ? { progress: row.progress } : {}),
    ...(error ? { error } : {}),
  };
}

export class RenderJobFollower {
  private readonly followed = new Map<string, { owner: RenderJobOwner; last?: AgentJobStatus }>();
  /** One chain per job, so its updates land in the order they happened. */
  private readonly chains = new Map<string, Promise<void>>();
  private unsubscribe: Promise<() => void> | null = null;

  constructor(private readonly deps: RenderJobFollowerDeps) {}

  isFollowing(jobId: string): boolean {
    return this.followed.has(jobId);
  }

  /** Start following a job; its current row is read at once, so a job that
   *  settled before this call is still folded. `current` is the status the
   *  artifact already records, so a row that agrees with it is not re-applied. */
  async follow(jobId: string, owner: RenderJobOwner, current?: AgentJobStatus): Promise<void> {
    if (!this.followed.has(jobId)) this.followed.set(jobId, { owner, last: current });
    this.unsubscribe ??= this.deps.port.subscribe((jobs) => this.onChanged(jobs));
    await this.unsubscribe;
    this.onChanged(await this.deps.port.list());
    await this.settledFor(jobId);
  }

  /** Wait until every update queued for this job so far has been applied. */
  async settledFor(jobId: string): Promise<void> {
    await this.chains.get(jobId);
  }

  private onChanged(jobs: RenderQueueJob[]): void {
    const byId = new Map(jobs.map((j) => [j.id, j]));
    for (const [jobId, entry] of this.followed) {
      const row = byId.get(jobId);
      const update = updateFromRow(entry.owner.artifactId, row);
      // Done, or gone from the queue: nothing can run this job again.
      const final = !row || update.status === 'completed';
      if (final) this.followed.delete(jobId);
      // A failed or cancelled row the user cleared keeps its own reason.
      if (!row && (entry.last === 'failed' || entry.last === 'cancelled')) continue;
      if (entry.last === update.status) continue;
      entry.last = update.status;
      this.queue(jobId, () => this.deps.apply(entry.owner, update));
    }
    if (this.followed.size === 0) this.stop();
  }

  private queue(jobId: string, step: () => Promise<void>): void {
    const run = async (): Promise<void> => {
      await this.chains.get(jobId);
      try {
        await step();
      } catch (err) {
        this.deps.onError(jobId, err);
      }
      if (this.chains.get(jobId) === next && !this.followed.has(jobId)) this.chains.delete(jobId);
    };
    const next = run();
    this.chains.set(jobId, next);
  }

  private stop(): void {
    const pending = this.unsubscribe;
    this.unsubscribe = null;
    if (!pending) return;
    void (async () => {
      try {
        (await pending)();
      } catch {
        // Nothing to undo: the subscription never started.
      }
    })();
  }
}
