// Reads the Queue screen's rows from main one page at a time (T17): never a
// request for every row. The screen keeps how many pages it shows and reads
// them again when main says the queue changed.

import type { RenderQueueJob, RenderQueueListRequest, RenderQueueListResponse } from '@shared/ipc/types';

export const QUEUE_PAGE_SIZE = 50;

export type FetchPage = (req: RenderQueueListRequest) => Promise<RenderQueueListResponse>;

export type QueuePagesResult = { ok: true; jobs: RenderQueueJob[]; total: number; paused: boolean } | { ok: false };

/**
 * Read the first `pages` pages. Rows that moved between two page reads are
 * kept once (by id). Stops early at the end of the queue.
 */
export async function readQueuePages(fetchPage: FetchPage, pages: number, pageSize = QUEUE_PAGE_SIZE): Promise<QueuePagesResult> {
  const seen = new Set<string>();
  const jobs: RenderQueueJob[] = [];
  let total = 0;
  let paused = false;
  for (let page = 0; page < Math.max(1, pages); page++) {
    const res = await fetchPage({ offset: page * pageSize, limit: pageSize });
    if (res.error) return { ok: false };
    total = res.total;
    paused = res.paused === true;
    for (const job of res.jobs) {
      if (!seen.has(job.id)) {
        seen.add(job.id);
        jobs.push(job);
      }
    }
    if ((page + 1) * pageSize >= total) break;
  }
  return { ok: true, jobs, total, paused };
}
