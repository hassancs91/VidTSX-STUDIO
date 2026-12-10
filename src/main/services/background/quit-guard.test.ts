import { describe, expect, it, vi } from 'vitest';
import { createQuitGuard, decideQuit, quitQuestion, type QuitAnswer } from './quit-guard';

describe('quit decision', () => {
  it('quits at once with nothing running', () => {
    expect(decideQuit({ running: 0, confirmed: false, bypass: false, asking: false })).toBe('quit');
  });
  it('asks with renders running, and waits while the question is up', () => {
    expect(decideQuit({ running: 2, confirmed: false, bypass: false, asking: false })).toBe('ask');
    expect(decideQuit({ running: 2, confirmed: false, bypass: false, asking: true })).toBe('wait');
  });
  it('never asks after "Quit anyway", for an update install or a Windows shutdown', () => {
    expect(decideQuit({ running: 1, confirmed: true, bypass: false, asking: false })).toBe('quit');
    expect(decideQuit({ running: 1, confirmed: false, bypass: true, asking: false })).toBe('quit');
  });
  it('words the question for one and for several renders', () => {
    expect(quitQuestion(1).message).toBe('A render is still running');
    expect(quitQuestion(3).message).toBe('3 renders are still running');
    expect(quitQuestion(1).buttons).toEqual(['Keep rendering', 'Quit anyway']);
  });
  it('promises a restart only to queue renders, and tells attached work to start again (T117)', () => {
    const queueOnly = quitQuestion({ queue: 2, attached: 0 }).detail;
    expect(queueOnly).toMatch(/goes back to the queue and starts again/);
    expect(queueOnly).not.toMatch(/flow/);
    const attachedOnly = quitQuestion({ queue: 0, attached: 1 }).detail;
    expect(attachedOnly).not.toMatch(/back to the queue/);
    expect(attachedOnly).toMatch(/not restarted: start it again from the flow, Studio or the builder/);
    const both = quitQuestion({ queue: 1, attached: 1 });
    expect(both.message).toBe('2 renders are still running');
    expect(both.detail).toMatch(/Queue screen goes back to the queue/);
    expect(both.detail).toMatch(/flow, Studio or the builder is not restarted/);
  });
});

function setup(opts: { running?: number; answer?: QuitAnswer | 'throw'; bypass?: boolean; runningThrows?: boolean } = {}) {
  let release: (a: QuitAnswer) => void = () => {};
  const ask = vi.fn(
    () =>
      new Promise<QuitAnswer>((resolve, reject) => {
        if (opts.answer === 'throw') reject(new Error('no dialog'));
        else if (opts.answer) resolve(opts.answer);
        else release = resolve;
      }),
  );
  const log = { info: vi.fn(), error: vi.fn() };
  const guard = createQuitGuard({
    running: () => {
      if (opts.runningThrows) throw new Error('queue gone');
      return opts.running ?? 0;
    },
    bypass: () => opts.bypass ?? false,
    ask,
    log,
  });
  return { guard, ask, log, answer: (a: QuitAnswer) => release(a) };
}

const tick = () => new Promise((r) => setTimeout(r, 0));

describe('quit guard', () => {
  it('lets a quit with nothing running go on without asking', () => {
    const t = setup();
    expect(t.guard.request(vi.fn())).toBe(true);
    expect(t.ask).not.toHaveBeenCalled();
  });

  it('"Keep rendering" stops the quit; the next quit asks again', async () => {
    const t = setup({ running: 1, answer: 'keep' });
    const resume = vi.fn();
    expect(t.guard.request(resume)).toBe(false);
    await tick();
    expect(resume).not.toHaveBeenCalled();
    expect(t.guard.asking()).toBe(false);
    expect(t.guard.request(resume)).toBe(false);
    expect(t.ask).toHaveBeenCalledTimes(2);
  });

  it('"Quit anyway" repeats the quit, which then goes on', async () => {
    const t = setup({ running: 1, answer: 'quit' });
    const resume = vi.fn();
    expect(t.guard.request(resume)).toBe(false);
    await tick();
    expect(resume).toHaveBeenCalledTimes(1);
    expect(t.guard.request(resume)).toBe(true);
  });

  it('asks once while the question is up', async () => {
    const t = setup({ running: 2 });
    expect(t.guard.request(vi.fn())).toBe(false);
    expect(t.guard.asking()).toBe(true);
    expect(t.guard.request(vi.fn())).toBe(false);
    expect(t.ask).toHaveBeenCalledTimes(1);
    t.answer('keep');
    await tick();
    expect(t.guard.asking()).toBe(false);
  });

  it('never asks when bypassed (update install, Windows shutting down)', () => {
    const t = setup({ running: 1, bypass: true });
    expect(t.guard.request(vi.fn())).toBe(true);
    expect(t.ask).not.toHaveBeenCalled();
  });

  it('a question that cannot be shown is logged and the quit goes on', async () => {
    const t = setup({ running: 1, answer: 'throw' });
    const resume = vi.fn();
    expect(t.guard.request(resume)).toBe(false);
    await tick();
    expect(t.log.error).toHaveBeenCalledWith('Could not ask before quitting; quitting as asked', expect.any(Error));
    expect(resume).toHaveBeenCalled();
  });

  it('a queue that cannot be read counts as nothing running (logged)', () => {
    const t = setup({ runningThrows: true });
    expect(t.guard.request(vi.fn())).toBe(true);
    expect(t.log.error).toHaveBeenCalled();
  });
});
