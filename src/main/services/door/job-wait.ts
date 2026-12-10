// Waits for a queue job to end (T31): resolves as soon as it is done, failed
// or cancelled, or after `maxMs` with its current state. A stop (the caller
// hung up) ends the wait early and leaves no listener behind.

import type { RenderQueueJob } from '../../../shared/ipc/types';
import type { DoorQueue } from './door-queue';

export const WAIT_MAX_SECONDS = 60;

export function hasEnded(job: RenderQueueJob): boolean {
  return job.status === 'done' || job.status === 'error' || job.status === 'cancelled';
}

export interface WaitTimers {
  set(fn: () => void, ms: number): unknown;
  clear(handle: unknown): void;
}

const realTimers: WaitTimers = {
  set: (fn, ms) => setTimeout(fn, ms),
  clear: (handle) => clearTimeout(handle as ReturnType<typeof setTimeout>),
};

export interface JobWait {
  /** The job when the wait ended (null: its row went away). */
  result: Promise<RenderQueueJob | null>;
  stop(): void;
}

export function waitForJob(queue: DoorQueue, id: string, maxMs: number, timers: WaitTimers = realTimers): JobWait {
  const now = queue.get(id);
  if (!now || hasEnded(now)) return { result: Promise.resolve(now), stop: () => undefined };
  let finish: (job: RenderQueueJob | null) => void = () => undefined;
  const result = new Promise<RenderQueueJob | null>((resolve) => {
    finish = resolve;
  });
  let open = true;
  const end = () => {
    if (!open) return;
    open = false;
    unsubscribe();
    timers.clear(timer);
    finish(queue.get(id));
  };
  const unsubscribe = queue.subscribe({
    changed: () => {
      const job = queue.get(id);
      if (!job || hasEnded(job)) end();
    },
  });
  const timer = timers.set(end, maxMs);
  return { result, stop: end };
}
