// T20: one job's processes are suspended and resumed exactly, a process a
// paused job starts is suspended at once, a failed pause leaves nothing
// suspended, and an ended job never leaves a suspended process behind.
import { describe, expect, it, vi } from 'vitest';
import { createJobPauser } from './job-pauser';
import { treeBelow, type ProcessSuspender } from './process-suspend';

function fakeSuspender(children: Record<number, number[]> = {}) {
  const suspended = new Set<number>();
  const calls: string[] = [];
  let fail = false;
  const suspender: ProcessSuspender = {
    async suspendTrees(roots, skip) {
      if (fail) throw new Error('access denied');
      const all = new Set<number>();
      const walk = (pid: number) => { all.add(pid); for (const c of children[pid] ?? []) walk(c); };
      roots.forEach(walk);
      const now = [...all].filter((p) => !skip.has(p));
      now.forEach((p) => suspended.add(p));
      calls.push(`suspend ${now.join(',')}`);
      return now;
    },
    async resume(pids) {
      pids.forEach((p) => suspended.delete(p));
      calls.push(`resume ${pids.join(',')}`);
    },
  };
  return { suspender, suspended, calls, setFail: (f: boolean) => { fail = f; } };
}

describe('job pauser (T20)', () => {
  it('suspends only the paused job\'s processes and their children, and resumes exactly those', async () => {
    const s = fakeSuspender({ 10: [11, 12] });
    const held = vi.fn();
    const pauser = createJobPauser({ suspender: s.suspender, onHeld: held });
    pauser.noteSpawn('a', 10);
    pauser.noteSpawn('b', 20);
    await pauser.pause('a');
    expect([...s.suspended].sort()).toEqual([10, 11, 12]);
    expect(pauser.isPaused('a')).toBe(true);
    expect(pauser.isPaused('b')).toBe(false);
    expect(held).toHaveBeenCalledWith('a', true);
    await pauser.resume('a');
    expect(s.suspended.size).toBe(0);
    expect(held).toHaveBeenLastCalledWith('a', false);
  });

  it('suspends a process the paused job starts, and resumes it with the rest', async () => {
    const s = fakeSuspender();
    const pauser = createJobPauser({ suspender: s.suspender });
    pauser.noteSpawn('a', 10);
    await pauser.pause('a');
    pauser.noteSpawn('a', 30);
    await pauser.resume('a'); // queued after the spawn's suspend
    expect(s.calls).toEqual(['suspend 10', 'suspend 30', 'resume 10,30']);
    expect(s.suspended.size).toBe(0);
  });

  it('a failed pause throws and leaves nothing suspended or held', async () => {
    const s = fakeSuspender();
    const held = vi.fn();
    const pauser = createJobPauser({ suspender: s.suspender, onHeld: held });
    pauser.noteSpawn('a', 10);
    s.setFail(true);
    await expect(pauser.pause('a')).rejects.toThrow('access denied');
    expect(pauser.isPaused('a')).toBe(false);
    expect(held).toHaveBeenLastCalledWith('a', false);
  });

  it('forgetting a paused job resumes its processes', async () => {
    const s = fakeSuspender();
    const pauser = createJobPauser({ suspender: s.suspender });
    pauser.noteSpawn('a', 10);
    await pauser.pause('a');
    pauser.forget('a');
    await new Promise((r) => setTimeout(r, 0));
    expect(s.suspended.size).toBe(0);
    expect(pauser.isPaused('a')).toBe(false);
  });

  it('pause then resume at once run in order', async () => {
    const s = fakeSuspender();
    const pauser = createJobPauser({ suspender: s.suspender });
    pauser.noteSpawn('a', 10);
    const p = pauser.pause('a');
    const r = pauser.resume('a');
    await Promise.all([p, r]);
    expect(s.calls).toEqual(['suspend 10', 'resume 10']);
  });
});

describe('treeBelow', () => {
  it('finds roots and every descendant, skipping dead roots and other processes', () => {
    const rows = [
      { pid: 1, ppid: 0, name: 'electron.exe' },
      { pid: 10, ppid: 1, name: 'chrome-headless-shell.exe' },
      { pid: 11, ppid: 10, name: 'chrome-headless-shell.exe' },
      { pid: 12, ppid: 11, name: 'conhost.exe' },
      { pid: 20, ppid: 1, name: 'ffmpeg.exe' },
    ];
    expect(treeBelow(rows, [10, 99]).sort()).toEqual([10, 11, 12]);
    expect(treeBelow(rows, [])).toEqual([]);
  });

  it('T107: an ended process is dropped, a live one of the same job is still paused', async () => {
    const s = fakeSuspender();
    const pauser = createJobPauser({ suspender: s.suspender });
    pauser.noteSpawn('a', 10);
    pauser.noteSpawn('a', 11);
    pauser.noteExit('a', 10);
    await pauser.pause('a');
    expect(s.calls).toEqual(['suspend 11']);
    // An exit for a job the pauser never saw changes nothing and never throws.
    expect(() => pauser.noteExit('nobody', 11)).not.toThrow();
  });

  it('T107: a suspended process that ends is not resumed by its id later', async () => {
    const s = fakeSuspender();
    const pauser = createJobPauser({ suspender: s.suspender });
    pauser.noteSpawn('a', 10);
    pauser.noteSpawn('a', 11);
    await pauser.pause('a');
    pauser.noteExit('a', 10);
    await pauser.resume('a');
    expect(s.calls).toEqual(['suspend 10,11', 'resume 11']);
  });
});
