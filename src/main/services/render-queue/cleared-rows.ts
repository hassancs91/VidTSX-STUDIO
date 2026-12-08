// Tells listeners which rows "Clear finished" removed (T30: the door deletes
// the stored source of an outside job whose row is gone). Wraps the job store
// the scheduler uses, so every clear goes through it.

import type { RenderQueueJob } from '../../../shared/ipc/types';
import type { JobStoreLike } from './scheduler-deps';
import { isFinishedStatus } from './job-store';

export type ClearedListener = (jobs: RenderQueueJob[]) => void;

export function withClearedRows<S extends JobStoreLike>(
  store: S,
  listeners: () => Iterable<ClearedListener>,
  onListenerError: (err: unknown) => void,
): S {
  const clear = store.clearFinished.bind(store);
  store.clearFinished = () => {
    const gone = store.list().filter((job) => isFinishedStatus(job.status));
    const removed = clear();
    if (removed > 0) {
      for (const listener of listeners()) {
        try {
          listener(gone);
        } catch (err) {
          onListenerError(err);
        }
      }
    }
    return removed;
  };
  return store;
}
