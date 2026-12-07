// Test-only: an in-memory job store with the real store's rules (positions
// given in arrival order and kept on update, pages in screen order, swaps).

import type { RenderQueueJob } from '../../../shared/ipc/types';
import { compareScreenOrder, type PositionedJob, type PositionSwap } from './job-order';
import type { JobStoreLike } from './scheduler';

export function memoryJobStore(options: { failSwap?: boolean } = {}): JobStoreLike {
  const rows = new Map<string, PositionedJob>();
  let last = 0;
  return {
    list: () => [...rows.values()].sort((a, b) => a.position - b.position).map((j) => ({ ...j })),
    get: (id) => {
      const row = rows.get(id);
      return row ? { ...row } : null;
    },
    put: (job: RenderQueueJob) => {
      const position = rows.get(job.id)?.position ?? ++last;
      rows.set(job.id, { ...job, position });
    },
    clearFinished: () => {
      let n = 0;
      for (const [id, j] of rows) if (['done', 'error', 'cancelled'].includes(j.status)) n += Number(rows.delete(id));
      return n;
    },
    page: (offset, limit) => [...rows.values()].sort(compareScreenOrder).slice(offset, offset + limit),
    count: () => rows.size,
    swapPositions: (swap: PositionSwap) => {
      if (options.failSwap) throw new Error('forced failure');
      for (const { id, position } of [swap.a, swap.b]) {
        const row = rows.get(id);
        if (row) rows.set(id, { ...row, position });
      }
    },
  };
}
