// T37: a command job waiting for the user's approval never starts, takes no
// slot, says "approval" on its row, refuses Start now, and starts once its
// row is amended (the approval service's yes).
import { describe, expect, it, vi } from 'vitest';
import { RenderQueueScheduler, type SchedulerDeps } from './scheduler';
import { memoryJobStore } from './memory-job-store';
import { APPROVAL_REFUSAL } from './force-rules';
import type { RenderJobOutcome } from './run-render-job';
import type { RenderQueueJob } from '../../../shared/ipc/types';

function job(id: string, extra: Partial<RenderQueueJob> = {}): RenderQueueJob {
  return {
    id, fileName: `${id}`, filePath: 'D:/p', compositionId: '', outputPath: 'D:/p', codec: 'h264',
    width: 0, height: 0, fps: 0, status: 'queued', progress: 0, framesRendered: 0, totalFrames: 0, createdAt: 1, kind: 'command', ...extra,
  };
}

function harness() {
  const started: string[] = [];
  const pending = new Map<string, (o: RenderJobOutcome) => void>();
  const deps: SchedulerDeps = {
    store: memoryJobStore(),
    emit: { changed: vi.fn(), progress: vi.fn(), complete: vi.fn(), thumbnail: vi.fn() },
    run: (j) => {
      started.push(j.id);
      return new Promise((resolve) => pending.set(j.id, resolve));
    },
    cancelEngine: () => true,
    freshOutputPath: async (j) => j.outputPath,
    limits: () => ({ heavyAtOnce: 1, coresFree: 0, lightAtOnce: 1, diskFloorGb: 0 }),
    later: () => undefined,
    now: () => 5,
  };
  return { queue: new RenderQueueScheduler(deps), started, pending };
}

describe('waiting for approval (T37)', () => {
  it('never starts and takes no slot: the next job runs in its place', () => {
    const h = harness();
    h.queue.submit(job('ask', { approvalAskedAt: 1 }));
    h.queue.submit(job('known'));
    expect(h.started).toEqual(['known']);
    expect(h.queue.get('ask')).toMatchObject({ status: 'queued', waitReason: 'approval' });
  });

  it('says approval even on a paused queue, and Start now refuses it', () => {
    const h = harness();
    h.queue.setPaused(true);
    h.queue.submit(job('ask', { approvalAskedAt: 1 }));
    expect(h.queue.get('ask')?.waitReason).toBe('approval');
    expect(h.queue.startNow('ask')).toEqual({ success: false, error: APPROVAL_REFUSAL });
    expect(h.started).toEqual([]);
  });

  it('starts once the ask is cleared; amendWaiting refuses rows that are not waiting', async () => {
    const h = harness();
    h.queue.submit(job('ask', { approvalAskedAt: 1 }));
    expect(h.queue.amendWaiting('ask', (j) => ({ ...j, approvalAskedAt: undefined }))).toBe(true);
    expect(h.started).toEqual(['ask']);
    expect(h.queue.amendWaiting('ask', (j) => j)).toBe(false);
    expect(h.queue.amendWaiting('gone', (j) => j)).toBe(false);
  });
});
