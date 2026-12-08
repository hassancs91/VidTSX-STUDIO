// T20: pause a running render. The scheduler's pause state, Start now pausing
// the other renders and resuming them when it ends or is cancelled, cancel and
// quit while paused (resume first: nothing stays suspended), the core share,
// and a failure just after a resume going back to waiting once.
import { describe, expect, it, vi } from 'vitest';
import { RenderQueueScheduler, type RunSlot, type SchedulerDeps } from './scheduler';
import { memoryJobStore } from './memory-job-store';
import type { RenderJobOutcome } from './run-render-job';
import type { RenderQueueJob } from '../../../shared/ipc/types';

const flush = () => new Promise((r) => setTimeout(r, 0));

function job(id: string, extra: Partial<RenderQueueJob> = {}): RenderQueueJob {
  return {
    id, fileName: `${id}.tsx`, filePath: `D:/w/${id}.tsx`, compositionId: id, outputPath: `D:/out/${id}.mp4`, codec: 'h264',
    width: 100, height: 100, fps: 30, status: 'queued', progress: 0, framesRendered: 0, totalFrames: 0, createdAt: 1, ...extra,
  };
}

function harness(opts: { heavyAtOnce?: number; noEngine?: boolean } = {}) {
  const pending = new Map<string, { resolve(o: RenderJobOutcome): void; slot: RunSlot }>();
  const suspended = new Set<string>();
  const events: string[] = [];
  let now = 1000;
  const deps: SchedulerDeps = {
    store: memoryJobStore(),
    emit: { changed: vi.fn(), progress: vi.fn(), complete: vi.fn(), thumbnail: vi.fn() },
    run: (j, _s, _c, slot) => new Promise((resolve) => pending.set(j.id, { resolve, slot })),
    cancelEngine: (id) => {
      events.push(`cancel ${id}${suspended.has(id) ? ' (still suspended!)' : ''}`);
      pending.get(id)?.resolve({ success: false, error: 'Cancelled' });
      return true;
    },
    freshOutputPath: async (j) => j.outputPath,
    limits: () => ({ heavyAtOnce: opts.heavyAtOnce ?? 1, coresFree: 2, lightAtOnce: 2, diskFloorGb: 5 }),
    totalCores: 10,
    later: () => undefined,
    now: () => now,
    log: { info: vi.fn(), error: vi.fn() },
    ...(opts.noEngine ? {} : {
      pauseEngine: async (id: string) => { suspended.add(id); events.push(`pause ${id}`); },
      resumeEngine: async (id: string) => { suspended.delete(id); events.push(`resume ${id}`); },
    }),
  };
  const queue = new RenderQueueScheduler(deps);
  const row = (id: string) => queue.list().find((j) => j.id === id);
  const end = async (id: string, outcome: RenderJobOutcome = { success: true }) => {
    pending.get(id)?.resolve(outcome);
    await flush();
  };
  return { queue, pending, suspended, events, row, end, advance: (ms: number) => { now += ms; } };
}

describe('pause a running render (T20)', () => {
  it('pauses and resumes a running render; the row shows it', async () => {
    const h = harness();
    h.queue.submit(job('a'));
    expect(await h.queue.pauseJob('a')).toEqual({ success: true });
    expect(h.suspended.has('a')).toBe(true);
    expect(h.row('a')).toMatchObject({ status: 'rendering', runPaused: true });
    expect(await h.queue.resumeJob('a')).toEqual({ success: true });
    expect(h.suspended.has('a')).toBe(false);
    expect(h.row('a')?.runPaused).toBeUndefined();
    await h.end('a');
    expect(h.row('a')?.status).toBe('done');
  });

  it('refuses a waiting job, a still, an unknown id, and a PC without the engine', async () => {
    const h = harness({ heavyAtOnce: 1 });
    h.queue.submit(job('a'));
    h.queue.submit(job('b'));
    h.queue.submit(job('s', { kind: 'still' }));
    expect((await h.queue.pauseJob('b')).success).toBe(false);
    expect((await h.queue.pauseJob('s')).error).toMatch(/single frame/);
    expect((await h.queue.pauseJob('zzz')).error).toMatch(/no longer in the queue/);
    const n = harness({ noEngine: true });
    n.queue.submit(job('a'));
    expect((await n.queue.pauseJob('a')).error).toMatch(/not available/);
  });

  it('a paused render keeps its place: nothing new starts in it', async () => {
    const h = harness();
    h.queue.submit(job('a'));
    h.queue.submit(job('b'));
    await h.queue.pauseJob('a');
    expect(h.row('b')?.status).toBe('queued');
  });

  it('cancelling a paused render resumes it first, then cancels; nothing stays suspended', async () => {
    const h = harness();
    h.queue.submit(job('a'));
    await h.queue.pauseJob('a');
    expect(h.queue.cancel('a')).toEqual({ success: true });
    await flush();
    await flush();
    expect(h.events).toEqual(['pause a', 'resume a', 'cancel a']);
    expect(h.row('a')?.status).toBe('cancelled');
  });

  it('a quit resumes paused renders before stopping them; the job returns to waiting', async () => {
    const h = harness();
    h.queue.submit(job('a'));
    await h.queue.pauseJob('a');
    await h.queue.stopForQuit();
    expect(h.events).toEqual(['pause a', 'resume a', 'cancel a']);
    expect(h.suspended.size).toBe(0);
    expect(h.row('a')?.status).toBe('queued');
  });
});

describe('Start now pauses the running renders (T20)', () => {
  it('pauses the running render, gives the forced one all the cores, and resumes when it ends', async () => {
    const h = harness();
    h.queue.submit(job('a'));
    h.queue.submit(job('b'));
    h.queue.startNow('b');
    await flush();
    expect(h.suspended.has('a')).toBe(true);
    expect(h.row('a')?.runPaused).toBe(true);
    expect(h.pending.get('b')?.slot.coreShare).toBe(8);
    await h.end('b');
    await flush();
    expect(h.suspended.has('a')).toBe(false);
    expect(h.row('a')).toMatchObject({ status: 'rendering' });
    expect(h.row('a')?.runPaused).toBeUndefined();
  });

  it('resumes them when the forced job is cancelled', async () => {
    const h = harness();
    h.queue.submit(job('a'));
    h.queue.submit(job('b'));
    h.queue.startNow('b');
    await flush();
    h.queue.cancel('b');
    await flush();
    await flush();
    expect(h.suspended.size).toBe(0);
    expect(h.row('a')?.status).toBe('rendering');
  });

  it('leaves a render the user paused paused when the forced job ends', async () => {
    const h = harness({ heavyAtOnce: 2 });
    h.queue.submit(job('a'));
    h.queue.submit(job('b'));
    h.queue.submit(job('c'));
    await h.queue.pauseJob('a');
    h.queue.startNow('c');
    await flush();
    expect([...h.suspended].sort()).toEqual(['a', 'b']);
    await h.end('c');
    await flush();
    expect([...h.suspended]).toEqual(['a']);
  });

  it('a forced still pauses nothing', async () => {
    const h = harness();
    h.queue.submit(job('a'));
    h.queue.submit(job('s', { kind: 'still' }));
    h.queue.setPaused(true);
    h.queue.startNow('s');
    await flush();
    expect(h.suspended.size).toBe(0);
  });
});

describe('a failure right after a pause (T20, pause-spike condition 2)', () => {
  it('goes back to waiting once, then fails for real', async () => {
    const h = harness();
    h.queue.submit(job('a'));
    await h.queue.pauseJob('a');
    await h.queue.resumeJob('a');
    h.advance(3_000);
    await h.end('a', { success: false, error: 'Timeout exceeded rendering frame 12' });
    // Put back and started again at once (the queue is idle).
    expect(h.row('a')?.status).toBe('rendering');
    await h.queue.pauseJob('a');
    await h.queue.resumeJob('a');
    await h.end('a', { success: false, error: 'Timeout exceeded rendering frame 12' });
    expect(h.row('a')?.status).toBe('error');
  });

  it('a failure long after the resume is a normal failure', async () => {
    const h = harness();
    h.queue.submit(job('a'));
    await h.queue.pauseJob('a');
    await h.queue.resumeJob('a');
    h.advance(10 * 60_000);
    await h.end('a', { success: false, error: 'boom' });
    expect(h.row('a')?.status).toBe('error');
  });
});
