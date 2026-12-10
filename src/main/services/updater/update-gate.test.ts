import { beforeEach, describe, expect, it, vi } from 'vitest';

const active = { remotion: 0, queue: 0, queueThrows: false };

vi.mock('../../../logging/log-engine', () => ({ logEngine: { warn: vi.fn() } }));
vi.mock('../remotion-renderer', () => ({ getActiveJobs: () => Array.from({ length: active.remotion }) }));
vi.mock('../render-queue', () => ({
  peekRunningJobs: () => {
    if (active.queueThrows) throw new Error('queue db gone');
    return active.queue;
  },
}));
vi.mock('../tsx-jobs/tsx-job-engine', () => ({ tsxJobEngine: { list: () => [] } }));
vi.mock('../download-manager', () => ({ getAllDownloads: () => [] }));

import { getUpdateBlockers } from './update-gate';

describe('update gate', () => {
  beforeEach(() => {
    active.remotion = 0;
    active.queue = 0;
    active.queueThrows = false;
  });

  it('is clear with nothing running', async () => {
    expect(await getUpdateBlockers()).toEqual([]);
  });

  it('counts queue renders the engine map misses (a Studio export, a flow step)', async () => {
    active.queue = 2;
    expect(await getUpdateBlockers()).toEqual(['2 renders in progress']);
  });

  it('takes the larger count, never the sum', async () => {
    active.queue = 1;
    active.remotion = 1;
    expect(await getUpdateBlockers()).toEqual(['1 render in progress']);
  });

  it('a probe that fails counts as not busy', async () => {
    active.queueThrows = true;
    expect(await getUpdateBlockers()).toEqual([]);
  });
});
