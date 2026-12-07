// Render processes below the app are lowered to below-normal priority (T14);
// nothing else on the machine is touched.
import { describe, expect, it, vi } from 'vitest';
import { createPriorityLowering, parseRows, renderPidsBelow, type ProcRow } from './lower-priority';

const ROOT = 100;
const rows: ProcRow[] = [
  { pid: 200, ppid: ROOT, name: 'chrome-headless-shell.exe' },
  { pid: 201, ppid: 200, name: 'chrome-headless-shell.exe' },
  { pid: 300, ppid: ROOT, name: 'ffmpeg.exe' },
  { pid: 310, ppid: ROOT, name: 'remotion.exe' },
  { pid: 311, ppid: 310, name: 'ffmpeg.exe' },
  { pid: 400, ppid: 999, name: 'chrome.exe' }, // the user's own browser
  { pid: 500, ppid: 600, name: 'ffmpeg.exe' }, // another app's ffmpeg
];

describe('renderPidsBelow', () => {
  it('finds the render processes started by the app, and only those', () => {
    expect(renderPidsBelow(rows, ROOT).sort()).toEqual([200, 201, 300, 310, 311]);
  });

  it('survives a parent loop', () => {
    expect(renderPidsBelow([{ pid: 1, ppid: 2, name: 'ffmpeg.exe' }, { pid: 2, ppid: 1, name: 'ffmpeg.exe' }], ROOT)).toEqual([]);
  });
});

describe('parseRows', () => {
  it('reads "pid ppid name" lines and skips noise', () => {
    expect(parseRows('12 34 ffmpeg.exe\r\n\r\nwarning\n 5 6 /usr/bin/ffmpeg\n')).toEqual([
      { pid: 12, ppid: 34, name: 'ffmpeg.exe' },
      { pid: 5, ppid: 6, name: 'ffmpeg' },
    ]);
  });
});

describe('createPriorityLowering', () => {
  it('lowers each render process once', async () => {
    const lower = vi.fn();
    const p = createPriorityLowering({ rootPid: ROOT, list: async () => rows, lower });
    expect((await p.tick()).sort()).toEqual([200, 201, 300, 310, 311]);
    expect(await p.tick()).toEqual([]);
    expect(lower).toHaveBeenCalledTimes(5);
  });

  it('goes on when a process ended before it could be lowered', async () => {
    const lower = vi.fn((pid: number) => {
      if (pid === 300) throw new Error('ESRCH');
    });
    const p = createPriorityLowering({ rootPid: ROOT, list: async () => rows, lower });
    expect(await p.tick()).not.toContain(300);
  });

  it('logs one warning when the process list cannot be read', async () => {
    const warn = vi.fn();
    const p = createPriorityLowering({ rootPid: ROOT, list: async () => { throw new Error('no powershell'); }, lower: vi.fn(), log: { info: vi.fn(), warn } });
    await p.tick();
    await p.tick();
    expect(warn).toHaveBeenCalledTimes(1);
  });
});
