// Progress of the renders running now, kept in memory (never written per
// tick) and folded into their rows when the queue is listed.

import type { RenderPhase, RenderQueueJob } from '../../../shared/ipc/types';

export interface LiveProgress {
  percent: number;
  phase: RenderPhase;
  message?: string;
  framesRendered?: number;
  totalFrames?: number;
}

export class LiveProgressBook {
  private readonly live = new Map<string, LiveProgress>();

  get(id: string): LiveProgress | undefined {
    return this.live.get(id);
  }

  begin(id: string): void {
    this.live.set(id, { percent: 0, phase: 'preparing' });
  }

  /** Remove and return a job's last progress. */
  end(id: string): LiveProgress | undefined {
    const last = this.live.get(id);
    this.live.delete(id);
    return last;
  }

  /** Record a tick; a tick without frame counts keeps the last ones. */
  tick(id: string, percent: number, phase: RenderPhase, message?: string, framesRendered?: number, totalFrames?: number): LiveProgress {
    const prev = this.live.get(id);
    const next: LiveProgress = {
      percent,
      phase,
      message,
      framesRendered: framesRendered ?? prev?.framesRendered,
      totalFrames: totalFrames ?? prev?.totalFrames,
    };
    this.live.set(id, next);
    return next;
  }

  /** A row with its live progress, when it is rendering. */
  withLive(job: RenderQueueJob): RenderQueueJob {
    const live = job.status === 'rendering' ? this.live.get(job.id) : undefined;
    if (!live) return job;
    return {
      ...job,
      progress: live.percent,
      framesRendered: live.framesRendered ?? job.framesRendered,
      totalFrames: live.totalFrames ?? job.totalFrames,
    };
  }
}
