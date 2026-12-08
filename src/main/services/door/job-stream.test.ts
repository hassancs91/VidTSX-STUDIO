import { describe, expect, it } from 'vitest';
import { fakeDoorQueue } from './fake-door-queue';
import { openJobStream, type IntervalTimers } from './job-stream';

interface Ev { event: string; data: Record<string, unknown> }
function sink() {
  const chunks: string[] = [];
  let ended = false;
  return {
    out: { write: (c: string) => chunks.push(c), end: () => (ended = true) },
    events: (): Ev[] =>
      chunks
        .filter((c) => c.startsWith('id: '))
        .map((c) => ({ event: /event: (\w+)/.exec(c)?.[1] ?? '', data: JSON.parse(/data: (.*)/.exec(c)?.[1] ?? '{}') as Record<string, unknown> })),
    chunks,
    ended: () => ended,
  };
}
const beats = () => {
  let fn: (() => void) | null = null;
  const timers: IntervalTimers = { every: (f) => ((fn = f), 1), clear: () => (fn = null) };
  return { timers, beat: () => fn?.(), active: () => fn !== null };
};

async function withJob() {
  const fake = fakeDoorQueue();
  const job = await fake.queue.submit({ filePath: 'C:/a.tsx', fileName: 'a.tsx', compositionId: 'a', codec: 'h264', width: 1, height: 1, fps: 30, source: 'outside' }, { callerName: 'x', defaultFolder: 'C:/out' });
  return { fake, id: job.id };
}

describe('openJobStream', () => {
  it('sends the state, progress, state changes and the final result in order, then ends', async () => {
    const { fake, id } = await withJob();
    const s = sink();
    const b = beats();
    openJobStream(fake.queue, id, s.out, { timers: b.timers });
    expect(s.chunks[0]).toBe('retry: 3000\n\n');
    fake.update(id, { status: 'rendering' });
    fake.progress({ jobId: id, phase: 'rendering', percent: 10.2, framesRendered: 3, totalFrames: 30 });
    fake.progress({ jobId: id, phase: 'rendering', percent: 10.4 });
    fake.progress({ jobId: 'other', phase: 'rendering', percent: 50 });
    fake.update(id, { progress: 50 });
    fake.progress({ jobId: id, phase: 'finishing', percent: 90 });
    b.beat();
    fake.update(id, { status: 'done', fileSize: 1234 });
    expect(s.events().map((e) => e.event)).toEqual(['state', 'state', 'progress', 'progress', 'done']);
    expect(s.events()[2].data).toMatchObject({ id, progress: 10, phase: 'rendering', framesRendered: 3, totalFrames: 30 });
    expect(s.events()[4].data).toMatchObject({ id, state: 'done', fileSize: 1234 });
    expect(s.chunks).toContain(': keep-alive\n\n');
    expect(s.ended()).toBe(true);
    expect(fake.listenerCount()).toBe(0);
    expect(b.active()).toBe(false);
  });

  it('a job that already ended gets done at once', async () => {
    const { fake, id } = await withJob();
    fake.update(id, { status: 'error', error: 'It failed.' });
    const s = sink();
    openJobStream(fake.queue, id, s.out, { timers: beats().timers });
    expect(s.events()).toEqual([{ event: 'done', data: expect.objectContaining({ state: 'error', error: 'It failed.' }) }]);
    expect(fake.listenerCount()).toBe(0);
  });

  it('stop (the caller hung up) removes its listener; a reconnect starts from the current state', async () => {
    const { fake, id } = await withJob();
    const first = sink();
    const stop = openJobStream(fake.queue, id, first.out, { timers: beats().timers });
    stop();
    expect(fake.listenerCount()).toBe(0);
    fake.update(id, { status: 'rendering', progress: 40 });
    const again = sink();
    openJobStream(fake.queue, id, again.out, { timers: beats().timers });
    expect(again.events()[0]).toEqual({ event: 'state', data: expect.objectContaining({ state: 'rendering', progress: 40 }) });
    expect(fake.listenerCount()).toBe(1);
  });

  it('a row removed mid-stream sends gone and ends', async () => {
    const { fake, id } = await withJob();
    const s = sink();
    openJobStream(fake.queue, id, s.out, { timers: beats().timers });
    fake.jobs.splice(0);
    fake.update(id, {});
    expect(s.events().at(-1)?.event).toBe('gone');
    expect(s.ended()).toBe(true);
  });
});
