import { describe, expect, it, vi } from 'vitest';
import { readQueuePages, type FetchPage } from './queue-pages';
import type { RenderQueueJob } from '@shared/ipc/types';

const row = (id: string) => ({ id }) as RenderQueueJob;
const rows = Array.from({ length: 7 }, (_, i) => row(`j${i}`));

function server(list: RenderQueueJob[]): FetchPage {
  return vi.fn(async ({ offset = 0, limit = 50 }) => ({ jobs: list.slice(offset, offset + limit), total: list.length, offset }));
}

describe('readQueuePages (T17)', () => {
  it('reads one page by default, each request at most one page', async () => {
    const fetch = server(rows);
    const res = await readQueuePages(fetch, 1, 3);
    expect(res).toEqual({ ok: true, jobs: rows.slice(0, 3), total: 7, paused: false });
    expect(fetch).toHaveBeenCalledTimes(1);
    expect(fetch).toHaveBeenCalledWith({ offset: 0, limit: 3 });
  });

  it('reads the pages the screen shows and stops at the end', async () => {
    const fetch = server(rows);
    const res = await readQueuePages(fetch, 5, 3);
    expect(res.ok && res.jobs.map((j) => j.id)).toEqual(rows.map((j) => j.id));
    expect(fetch).toHaveBeenCalledTimes(3);
  });

  it('keeps a row once when it moved between two page reads', async () => {
    const pages = [[row('a'), row('b')], [row('b'), row('c')]];
    const fetch: FetchPage = async ({ offset = 0 }) => ({ jobs: pages[offset / 2] ?? [], total: 4, offset });
    const res = await readQueuePages(fetch, 2, 2);
    expect(res.ok && res.jobs.map((j) => j.id)).toEqual(['a', 'b', 'c']);
  });

  it('passes on the paused state main reports (T18)', async () => {
    const fetch: FetchPage = async () => ({ jobs: [row('a')], total: 1, offset: 0, paused: true });
    expect(await readQueuePages(fetch, 1)).toMatchObject({ ok: true, paused: true });
  });

  it('reports a failed read', async () => {
    const fetch: FetchPage = async () => ({ jobs: [], total: 0, offset: 0, error: 'Could not read the render queue.' });
    expect(await readQueuePages(fetch, 1)).toEqual({ ok: false });
  });
});
