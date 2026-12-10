// T138: Retry on a command job whose command is not approved puts it back as
// waiting for the user's answer (fresh 24 hours, nothing runs); an approved
// command's Retry runs at once; a check that fails asks (the safe side).
import { describe, expect, it, vi } from 'vitest';
import { RenderQueueScheduler, type SchedulerDeps } from './scheduler';
import { memoryJobStore } from './memory-job-store';
import type { RenderJobOutcome } from './run-render-job';
import type { RenderQueueJob } from '../../../shared/ipc/types';
import type { QueueEmitter } from './queue-emitter';

function refusedCommand(id: string): RenderQueueJob {
  return {
    id,
    kind: 'command',
    fileName: 'node quick.mjs',
    filePath: 'D:/proj',
    compositionId: '',
    outputPath: 'D:/proj',
    codec: 'h264',
    width: 0,
    height: 0,
    fps: 0,
    status: 'error',
    error: 'This command was not approved in VidTSX, so it did not run.',
    progress: 0,
    framesRendered: 0,
    totalFrames: 0,
    createdAt: 1,
    completedAt: 5,
    source: 'outside',
    command: { folder: 'D:/proj', program: 'node', args: ['quick.mjs'] },
  };
}

function harness(needsApproval?: SchedulerDeps['retryNeedsApproval']) {
  const runs: string[] = [];
  const emit: QueueEmitter = { changed: vi.fn(), progress: vi.fn(), complete: vi.fn(), thumbnail: vi.fn() };
  const store = memoryJobStore();
  const deps: SchedulerDeps = {
    store,
    emit,
    run: (j) => {
      runs.push(j.id);
      return new Promise<RenderJobOutcome>(() => {}); // still running
    },
    cancelEngine: () => true,
    freshOutputPath: async (j) => j.outputPath,
    retryNeedsApproval: needsApproval,
    now: () => 1_000,
  };
  return { queue: new RenderQueueScheduler(deps), store, runs };
}

describe('Retry on a command job (T138)', () => {
  it('a command not approved waits for the user\'s answer again, from now, and does not run', async () => {
    const seen: string[] = [];
    const { queue, store, runs } = harness(async (j) => {
      seen.push(j.id);
      return true;
    });
    store.put(refusedCommand('c'));
    expect((await queue.retry('c')).success).toBe(true);
    expect(seen).toEqual(['c']);
    expect(store.get('c')).toMatchObject({ status: 'queued', approvalAskedAt: 1_000, error: undefined });
    expect(runs).toEqual([]);
  });

  it('an approved command runs at once', async () => {
    const { queue, store, runs } = harness(async () => false);
    store.put(refusedCommand('c'));
    expect((await queue.retry('c')).success).toBe(true);
    expect(store.get('c')?.status).toBe('rendering');
    expect(store.get('c')?.approvalAskedAt).toBeUndefined();
    expect(runs).toEqual(['c']);
  });

  it('a failing approval check asks rather than runs', async () => {
    const { queue, store, runs } = harness(async () => {
      throw new Error('settings unreadable');
    });
    store.put(refusedCommand('c'));
    expect((await queue.retry('c')).success).toBe(true);
    expect(store.get('c')).toMatchObject({ status: 'queued', approvalAskedAt: 1_000 });
    expect(runs).toEqual([]);
  });

  it('an old ask time from before is never carried into the retry', async () => {
    const { queue, store, runs } = harness(async () => false);
    store.put({ ...refusedCommand('c'), status: 'cancelled', approvalAskedAt: 7 });
    expect((await queue.retry('c')).success).toBe(true);
    expect(store.get('c')?.approvalAskedAt).toBeUndefined();
    expect(runs).toEqual(['c']);
  });
});
