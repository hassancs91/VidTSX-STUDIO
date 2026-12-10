// T16: renders wait when their output drive is nearly full. The row says so
// and names the drive, jobs on other drives start, freed space starts the job
// without a click, and an unreadable drive never holds a job back.
import { describe, expect, it, vi } from 'vitest';
import { RenderQueueScheduler, DISK_RECHECK_MS, type SchedulerDeps } from './scheduler';
import { memoryJobStore } from './memory-job-store';
import type { RenderJobOutcome } from './run-render-job';
import type { RenderQueueJob } from '../../../shared/ipc/types';

const GB = 1024 ** 3;

function job(id: string, outputPath: string): RenderQueueJob {
  return {
    id, fileName: `${id}.tsx`, filePath: `D:/w/${id}.tsx`, compositionId: id, outputPath, codec: 'h264', width: 100,
    height: 100, fps: 30, status: 'queued', progress: 0, framesRendered: 0, totalFrames: 0, createdAt: 1,
  };
}

function harness(free: Record<string, number | null>) {
  const timers: Array<() => void> = [];
  const pending = new Map<string, (o: RenderJobOutcome) => void>();
  const log = { info: vi.fn(), error: vi.fn() };
  const emit = { changed: vi.fn(), progress: vi.fn(), complete: vi.fn(), thumbnail: vi.fn() };
  const deps: SchedulerDeps = {
    store: memoryJobStore(),
    emit,
    run: (j) => new Promise((resolve) => pending.set(j.id, resolve)),
    cancelEngine: () => true,
    freshOutputPath: async (j) => j.outputPath,
    limits: () => ({ heavyAtOnce: 1, coresFree: 2, lightAtOnce: 2, diskFloorGb: 5 }),
    freeSpace: (drive) => {
      const v = free[drive];
      if (v === undefined) throw new Error(`no drive ${drive}`);
      return v;
    },
    later: (fn) => timers.push(fn),
    now: () => 1,
    log,
  };
  const queue = new RenderQueueScheduler(deps);
  const row = (id: string) => queue.list().find((j) => j.id === id);
  const runTimers = () => timers.splice(0).forEach((fn) => fn());
  return { queue, row, timers, runTimers, log, emit };
}

describe('disk floor (T16)', () => {
  it('keeps a job waiting while its drive is under the floor, and the row names the drive', () => {
    const h = harness({ 'D:': 2 * GB });
    h.queue.submit(job('a', 'D:/out/a.mp4'));
    expect(h.row('a')).toMatchObject({ status: 'queued', waitReason: 'disk', waitDrive: 'D:' });
  });

  it('starts a job writing to another drive with enough space while the first waits', () => {
    const h = harness({ 'D:': 2 * GB, 'E:': 40 * GB });
    h.queue.submit(job('a', 'D:/out/a.mp4'));
    h.queue.submit(job('b', 'E:/out/b.mp4'));
    expect(h.row('a')).toMatchObject({ status: 'queued', waitReason: 'disk' });
    expect(h.row('b')?.status).toBe('rendering');
  });

  it('starts the held job on its own once space is freed', () => {
    const free: Record<string, number> = { 'D:': 2 * GB };
    const h = harness(free);
    h.queue.submit(job('a', 'D:/out/a.mp4'));
    expect(h.timers).toHaveLength(1);
    h.runTimers(); // still full: looks again later
    expect(h.row('a')?.status).toBe('queued');
    expect(h.timers).toHaveLength(1);
    free['D:'] = 20 * GB;
    h.runTimers();
    expect(h.row('a')?.status).toBe('rendering');
    expect(h.timers).toHaveLength(0);
    expect(DISK_RECHECK_MS).toBeGreaterThan(0);
  });

  it('starts the job and logs when the free space cannot be read', () => {
    const h = harness({});
    h.queue.submit(job('a', 'Z:/out/a.mp4'));
    expect(h.row('a')?.status).toBe('rendering');
    expect(h.log.error).toHaveBeenCalledWith(expect.stringMatching(/free space/), expect.any(Error), { drive: 'Z:', jobId: 'a' });
  });

  it('a job waiting behind a running render on a full drive says disk, not limit', () => {
    const h = harness({ 'D:': 2 * GB, 'E:': 40 * GB });
    h.queue.submit(job('b', 'E:/out/b.mp4'));
    h.queue.submit(job('c', 'E:/out/c.mp4'));
    h.queue.submit(job('a', 'D:/out/a.mp4'));
    expect(h.row('c')?.waitReason).toBe('limit');
    expect(h.row('a')).toMatchObject({ waitReason: 'disk', waitDrive: 'D:' });
  });

  it('T109: Start now reads the drive afresh; a drive that cannot be read starts the job (and logs)', () => {
    const free: Record<string, number | null> = { 'D:': 50 * GB };
    const h = harness(free);
    h.queue.submit(job('a', 'D:/out/a.mp4'));
    h.queue.submit(job('b', 'D:/out/b.mp4'));
    expect(h.row('b')?.waitReason).toBe('limit');
    free['D:'] = null; // unreadable since the last look
    expect(h.queue.startNow('b')).toEqual({ success: true });
    expect(h.row('b')?.status).toBe('rendering');
    expect(h.log.error).toHaveBeenCalled();
  });
});
