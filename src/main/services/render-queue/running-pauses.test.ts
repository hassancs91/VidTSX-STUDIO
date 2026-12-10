// T20: the paused set, who paused whom, and the pause-casualty rule
// (pause-spike.md condition 2): a failure while paused or just after a resume
// goes back to waiting once; a second one, or a late one, is a real failure.
import { describe, expect, it, vi } from 'vitest';
import { CASUALTY_WINDOW_MS, RunningPauses } from './running-pauses';

function setup() {
  let now = 1000;
  const engine = { pauseEngine: vi.fn(async () => undefined), resumeEngine: vi.fn(async () => undefined) };
  const pauses = new RunningPauses(engine, () => now);
  return { pauses, engine, advance: (ms: number) => { now += ms; } };
}

describe('running pauses (T20)', () => {
  it('is not available without an engine, and refuses to pause', async () => {
    const pauses = new RunningPauses(undefined, () => 0);
    expect(pauses.available).toBe(false);
    await expect(pauses.pause('a')).rejects.toThrow();
  });

  it('remembers which Start now job paused which render', async () => {
    const { pauses } = setup();
    await pauses.pause('a', 'forced');
    await pauses.pause('b');
    expect(pauses.pausedBy('forced')).toEqual(['a']);
    expect(pauses.countAmong(['a', 'b', 'c'])).toBe(2);
  });

  it('a failed engine pause unmarks the job', async () => {
    const { pauses, engine } = setup();
    engine.pauseEngine.mockRejectedValueOnce(new Error('no'));
    await expect(pauses.pause('a')).rejects.toThrow('no');
    expect(pauses.isPaused('a')).toBe(false);
  });

  it('shows a paused rendering row as runPaused, and nothing else', async () => {
    const { pauses } = setup();
    await pauses.pause('a');
    const row = { id: 'a', status: 'rendering' } as never;
    expect(pauses.view(row)).toMatchObject({ runPaused: true });
    expect(pauses.view({ id: 'b', status: 'rendering' } as never)).not.toHaveProperty('runPaused');
  });

  it('counts a failure just after a resume as a casualty, once', async () => {
    const { pauses, advance } = setup();
    await pauses.pause('a');
    await pauses.resume('a');
    advance(5_000);
    expect(pauses.takeCasualty('a')).toBe(true);
    pauses.forget('a', true);
    await pauses.pause('a');
    await pauses.resume('a');
    expect(pauses.takeCasualty('a')).toBe(false);
  });

  it('a failure long after the resume, or with no pause, is a real failure', async () => {
    const { pauses, advance } = setup();
    expect(pauses.takeCasualty('x')).toBe(false);
    await pauses.pause('a');
    await pauses.resume('a');
    advance(CASUALTY_WINDOW_MS + 1);
    expect(pauses.takeCasualty('a')).toBe(false);
  });
});
