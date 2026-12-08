// Which queue rows offer Start now (T19, PLAN decision D6): every waiting job,
// whatever its source, except one waiting for the user's approval of its
// command. Shared so the screen and main's check agree.

import type { RenderQueueJob } from './ipc/types';

export function canStartNow(job: Pick<RenderQueueJob, 'status' | 'waitReason'>): boolean {
  return job.status === 'queued' && job.waitReason !== 'approval';
}
