// A live stream of one job (T31), as server-sent events: its current state at
// once, then progress and state changes as they happen, then "done" with the
// final job and the end of the stream. A dropped caller reconnects to the
// same URL and starts again from the current state (`retry` tells it how
// soon). A comment line every `heartbeatMs` keeps proxies and tunnels open.

import type { RenderQueueJob } from '../../../shared/ipc/types';
import type { DoorQueue } from './door-queue';
import { doorJob } from './job-view';
import { hasEnded } from './job-wait';

export const STREAM_RETRY_MS = 3000;
export const STREAM_HEARTBEAT_MS = 15_000;

export interface StreamOut {
  write(chunk: string): void;
  end(): void;
}

export interface IntervalTimers {
  every(fn: () => void, ms: number): unknown;
  clear(handle: unknown): void;
}

const realIntervals: IntervalTimers = {
  every: (fn, ms) => setInterval(fn, ms),
  clear: (handle) => clearInterval(handle as ReturnType<typeof setInterval>),
};

/** Starts the stream; returns the stop function (also called when it ends). */
export function openJobStream(
  queue: DoorQueue,
  id: string,
  out: StreamOut,
  opts: { heartbeatMs?: number; timers?: IntervalTimers } = {},
): () => void {
  const timers = opts.timers ?? realIntervals;
  let seq = 0;
  let open = true;
  const send = (event: string, data: unknown) => out.write(`id: ${++seq}\nevent: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
  let lastStatus: RenderQueueJob['status'] | null = null;
  let lastProgress = '';

  const stop = () => {
    if (!open) return;
    open = false;
    unsubscribe();
    timers.clear(beat);
    out.end();
  };
  const report = () => {
    if (!open) return;
    const job = queue.get(id);
    if (!job) {
      send('gone', { id, error: 'The job was removed from the queue.' });
      stop();
      return;
    }
    if (hasEnded(job)) {
      send('done', doorJob(job));
      stop();
      return;
    }
    if (job.status !== lastStatus) {
      lastStatus = job.status;
      send('state', doorJob(job));
    }
  };

  out.write(`retry: ${STREAM_RETRY_MS}\n\n`);
  const unsubscribe = queue.subscribe({
    changed: report,
    progress: (event) => {
      if (!open || event.jobId !== id) return;
      const progress = Math.round(event.percent);
      const key = `${progress}|${event.phase}`;
      if (key === lastProgress) return;
      lastProgress = key;
      send('progress', {
        id,
        progress,
        phase: event.phase,
        ...(event.framesRendered !== undefined ? { framesRendered: event.framesRendered } : {}),
        ...(event.totalFrames !== undefined ? { totalFrames: event.totalFrames } : {}),
      });
    },
  });
  const beat = timers.every(() => open && out.write(': keep-alive\n\n'), opts.heartbeatMs ?? STREAM_HEARTBEAT_MS);
  report();
  return stop;
}
