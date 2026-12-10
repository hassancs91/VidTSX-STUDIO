// Which lane a job runs in and how many places that lane has (T15). A job
// only ever takes a place in its own lane.

import type { RenderQueueJob } from '../../../shared/ipc/types';
import { laneOfKind, type JobLane } from '../../../shared/render-job-lane';
import type { QueueLimits } from './queue-limits';

export type { JobLane };
export const LANES: readonly JobLane[] = ['heavy', 'light'];

export function laneOf(job: Pick<RenderQueueJob, 'kind'>): JobLane {
  return laneOfKind(job.kind);
}

export function laneLimit(limits: QueueLimits, lane: JobLane): number {
  return lane === 'light' ? limits.lightAtOnce : limits.heavyAtOnce;
}
