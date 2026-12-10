import { describe, expect, it } from 'vitest';
import { fakeDoorQueue } from './fake-door-queue';
import { waitForJob, type WaitTimers } from './job-wait';

function manualTimers() {
  const pending = new Map<number, { fn: () => void; at: number }>();
  let now = 0;
  let next = 1;
  const timers: WaitTimers = {
    set: (fn, ms) => {
      pending.set(next, { fn, at: now + ms });
      return next++;
    },
    clear: (h) => {
      pending.delete(h as number);
    },
  };
  const advance = (ms: number) => {
    now += ms;
    for (const [h, t] of [...pending]) if (t.at <= now) {
      pending.delete(h);
      t.fn();
    }
  };
  return { timers, advance, count: () => pending.size };
}

async function withJob() {
  const fake = fakeDoorQueue();
  const job = await fake.queue.submit({ filePath: 'C:/a.tsx', fileName: 'a.tsx', compositionId: 'a', codec: 'h264', width: 1, height: 1, fps: 30, source: 'outside' }, { callerName: 'x', defaultFolder: 'C:/out' });
  return { fake, id: job.id };
}

describe('waitForJob', () => {
  it('resolves as soon as the job ends, with its final state, and stops listening', async () => {
    const { fake, id } = await withJob();
    const t = manualTimers();
    const wait = waitForJob(fake.queue, id, 60_000, t.timers);
    fake.update(id, { status: 'rendering' });
    expect(fake.listenerCount()).toBe(1);
    fake.update(id, { status: 'done' });
    expect((await wait.result)?.status).toBe('done');
    expect(fake.listenerCount()).toBe(0);
    expect(t.count()).toBe(0);
  });

  it('returns the current state after the time limit when the job is still running', async () => {
    const { fake, id } = await withJob();
    const t = manualTimers();
    fake.update(id, { status: 'rendering' });
    const wait = waitForJob(fake.queue, id, 60_000, t.timers);
    t.advance(59_999);
    let settled = false;
    void wait.result.then(() => (settled = true));
    await Promise.resolve();
    expect(settled).toBe(false);
    t.advance(1);
    expect((await wait.result)?.status).toBe('rendering');
    expect(fake.listenerCount()).toBe(0);
  });

  it('returns at once for a job that already ended, without listening', async () => {
    const { fake, id } = await withJob();
    fake.update(id, { status: 'cancelled' });
    const t = manualTimers();
    const wait = waitForJob(fake.queue, id, 60_000, t.timers);
    expect((await wait.result)?.status).toBe('cancelled');
    expect(fake.listenerCount()).toBe(0);
    expect(t.count()).toBe(0);
  });

  it('a stop (caller hung up) ends the wait and leaves nothing behind; a removed row gives null', async () => {
    const { fake, id } = await withJob();
    const t = manualTimers();
    const wait = waitForJob(fake.queue, id, 60_000, t.timers);
    wait.stop();
    expect((await wait.result)?.status).toBe('queued');
    expect(fake.listenerCount()).toBe(0);
    expect(t.count()).toBe(0);
    const gone = waitForJob(fake.queue, id, 60_000, t.timers);
    fake.jobs.splice(0);
    fake.update(id, {});
    expect(await gone.result).toBeNull();
  });
});
