// Run a feature's own render work as a job in the app's one queue and wait
// for it (T22/T23). The job appears on the Queue screen under its source,
// waits for its lane's limit, obeys pause and Start now, and can be cancelled
// there. The promise settles with the body's own result, its own error, or a
// QueueJobCancelledError. The port is an interface, so callers are tested
// against a fake queue.

import type { RenderQueueJob } from '../../../shared/ipc/types';
import {
  attachedJobRecord,
  registerAttached,
  takeAttachedResult,
  type AttachedSlot,
  type AttachedSpec,
} from './attached-jobs';
import type { RenderSource } from './render-source';

/** Cancelled from the Queue screen (or by the caller's own signal). */
export class QueueJobCancelledError extends Error {
  constructor(message = 'The render was cancelled from the render queue.') {
    super(message);
    this.name = 'QueueJobCancelledError';
  }
}

export interface QueuedWorkPort {
  submit(job: RenderQueueJob): void;
  cancel(id: string): void;
  /** The job's current row, or null once it is gone. */
  get(id: string): RenderQueueJob | null;
  /** Hear every change of the queue; returns the unsubscribe call. */
  subscribe(onChanged: () => void): () => void;
}

export interface RunInQueueOptions {
  source: RenderSource;
  /** The caller's own stop (a flow run cancelled): cancels the job too. */
  signal?: AbortSignal;
  now?: () => number;
}

/** Submit `body` as an attached job and settle when the job has ended. */
export function runInQueue<T>(
  port: QueuedWorkPort,
  spec: AttachedSpec,
  body: (slot: AttachedSlot) => Promise<T>,
  opts: RunInQueueOptions,
): Promise<T> {
  if (opts.signal?.aborted) return Promise.reject(new QueueJobCancelledError('Cancelled.'));
  const job = attachedJobRecord(spec, opts.source, (opts.now ?? Date.now)());
  registerAttached(job.id, body);
  return new Promise<T>((resolve, reject) => {
    let settled = false;
    let unsubscribe = (): void => {};
    const onCallerAbort = () => port.cancel(job.id);
    const settle = (fn: () => void) => {
      if (settled) return;
      settled = true;
      unsubscribe();
      opts.signal?.removeEventListener('abort', onCallerAbort);
      fn();
    };
    const check = () => {
      const row = port.get(job.id);
      if (!row) {
        takeAttachedResult(job.id);
        settle(() => reject(new QueueJobCancelledError('The job was removed from the render queue.')));
        return;
      }
      if (row.status === 'done') {
        const { result } = takeAttachedResult(job.id);
        settle(() => resolve(result as T));
      } else if (row.status === 'cancelled') {
        takeAttachedResult(job.id);
        const byCaller = opts.signal?.aborted === true;
        settle(() => reject(new QueueJobCancelledError(byCaller ? 'Cancelled.' : undefined)));
      } else if (row.status === 'error') {
        const { error } = takeAttachedResult(job.id);
        settle(() => reject(error instanceof Error ? error : new Error(row.error ?? 'The render failed.')));
      }
    };
    unsubscribe = port.subscribe(check);
    opts.signal?.addEventListener('abort', onCallerAbort, { once: true });
    try {
      port.submit(job);
    } catch (err) {
      takeAttachedResult(job.id);
      settle(() => reject(err instanceof Error ? err : new Error(String(err))));
      return;
    }
    check();
  });
}
