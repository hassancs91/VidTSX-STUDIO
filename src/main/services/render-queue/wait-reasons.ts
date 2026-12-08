// Why each waiting job has not started (PLAN step 2), as the Queue screen
// shows it. Worked out by the scheduler at every look, never stored. Today:
// a command waiting for approval (T37), a paused queue (T18), a nearly full
// output drive (T16) or a full lane ('limit').

import type { RenderQueueJob } from '../../../shared/ipc/types';

export class WaitReasons {
  /** Waiting jobs held by a nearly full drive, with that drive. */
  private disk = new Map<string, string>();
  /** The whole queue is paused (T18): every waiting job says so first. */
  paused = false;

  /** Replace the disk holds; true when anything a row shows changed. */
  setDiskHolds(next: Map<string, string>): boolean {
    const same = next.size === this.disk.size && [...next].every(([id, drive]) => this.disk.get(id) === drive);
    this.disk = next;
    return !same;
  }

  get anyDiskHold(): boolean {
    return this.disk.size > 0;
  }

  /** A row with its wait reason (waiting jobs only). */
  view(job: RenderQueueJob): RenderQueueJob {
    if (job.status !== 'queued') return job;
    // Its own yes comes first: a resume or free space would not start it (T37).
    if (job.approvalAskedAt !== undefined) return { ...job, waitReason: 'approval' };
    if (this.paused) return { ...job, waitReason: 'paused' };
    const drive = this.disk.get(job.id);
    return drive ? { ...job, waitReason: 'disk', waitDrive: drive } : { ...job, waitReason: 'limit' };
  }
}
