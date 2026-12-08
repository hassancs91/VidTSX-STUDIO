// The queue's two orders (release-1.6 PLAN step 2, T17), as pure functions so
// the scheduler, the store's tests and the screen agree on them:
//  - start order: which waiting job starts next (high before normal before
//    low; inside a level, the lower position first);
//  - screen order: running jobs, then waiting jobs in start order, then
//    finished jobs, newest first.
// Plus the reorder rule: "move up / down" swaps a waiting job with its
// neighbour inside the same priority level.

import type { RenderQueueJob, RenderQueueJobStatus } from '../../../shared/ipc/types';

export const DEFAULT_PRIORITY = 1;

const priorityOf = (job: RenderQueueJob): number => job.priority ?? DEFAULT_PRIORITY;
const positionOf = (job: RenderQueueJob & { position?: number }): number => job.position ?? 0;

/** A job with the store's position attached (the store owns positions). */
export type PositionedJob = RenderQueueJob & { position: number };

/** Which waiting job starts first: higher priority, then lower position, then older. */
export function compareStartOrder(a: PositionedJob, b: PositionedJob): number {
  return priorityOf(b) - priorityOf(a) || positionOf(a) - positionOf(b) || a.createdAt - b.createdAt;
}

const STATUS_RANK: Record<RenderQueueJobStatus, number> = { rendering: 0, queued: 1, done: 2, error: 2, cancelled: 2 };

/** The order rows appear in on the Queue screen. */
export function compareScreenOrder(a: PositionedJob, b: PositionedJob): number {
  const rank = STATUS_RANK[a.status] - STATUS_RANK[b.status];
  if (rank !== 0) return rank;
  if (a.status === 'rendering') return (a.startedAt ?? 0) - (b.startedAt ?? 0) || positionOf(a) - positionOf(b);
  if (a.status === 'queued') return compareStartOrder(a, b);
  return (b.completedAt ?? b.createdAt) - (a.completedAt ?? a.createdAt) || positionOf(b) - positionOf(a);
}

/** A waiting command job the user has not said yes to yet (T37): it never starts. */
export const awaitsApproval = (job: RenderQueueJob): boolean => job.status === 'queued' && job.approvalAskedAt !== undefined;

/** The next waiting job to start, or null. */
export function nextToStart(jobs: readonly PositionedJob[]): PositionedJob | null {
  const waiting = jobs.filter((j) => j.status === 'queued' && !awaitsApproval(j)).sort(compareStartOrder);
  return waiting[0] ?? null;
}

/** Two rows' new positions after a move: the job and its neighbour swap places. */
export interface PositionSwap {
  a: { id: string; position: number };
  b: { id: string; position: number };
}

/**
 * Where "move up / down" puts a job. Null when nothing should change: the job
 * is not waiting (already started or finished), or it is already first (up)
 * or last (down) inside its priority level.
 */
export function planMove(jobs: readonly PositionedJob[], id: string, direction: 'up' | 'down'): PositionSwap | null {
  const job = jobs.find((j) => j.id === id);
  if (!job || job.status !== 'queued') return null;
  const level = jobs
    .filter((j) => j.status === 'queued' && priorityOf(j) === priorityOf(job))
    .sort(compareStartOrder);
  const at = level.findIndex((j) => j.id === id);
  const other = level[direction === 'up' ? at - 1 : at + 1];
  if (!other) return null;
  return {
    a: { id: job.id, position: other.position },
    b: { id: other.id, position: job.position },
  };
}
