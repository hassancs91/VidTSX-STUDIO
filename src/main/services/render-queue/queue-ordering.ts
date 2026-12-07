// The user's order controls on waiting jobs (T17): move up / down inside a
// priority level, and change the level. Both only touch waiting jobs; on a
// job that already started, or a move past the end of its level, they change
// nothing and are not an error.

import type { RenderJobPriority, RenderQueueJob } from '../../../shared/ipc/types';
import { planMove, type PositionedJob, type PositionSwap } from './job-order';

export interface OrderingStore {
  list(): PositionedJob[];
  get(id: string): RenderQueueJob | null;
  put(job: RenderQueueJob): void;
  swapPositions(swap: PositionSwap): void;
}

/** 'missing': no such job. 'unchanged': nothing to do. 'changed': saved. */
export type OrderingResult = 'missing' | 'unchanged' | 'changed';

export function moveJob(store: OrderingStore, id: string, direction: 'up' | 'down'): OrderingResult {
  const jobs = store.list();
  if (!jobs.some((j) => j.id === id)) return 'missing';
  const swap = planMove(jobs, id, direction);
  if (!swap) return 'unchanged';
  store.swapPositions(swap);
  return 'changed';
}

export function setJobPriority(store: OrderingStore, id: string, priority: RenderJobPriority): OrderingResult {
  const job = store.get(id);
  if (!job) return 'missing';
  if (job.status !== 'queued' || (job.priority ?? 1) === priority) return 'unchanged';
  store.put({ ...job, priority });
  return 'changed';
}
