import { describe, expect, it, vi } from 'vitest';
import { renameWithRetry } from './rename-retry';

function errno(code: string): NodeJS.ErrnoException {
  const err: NodeJS.ErrnoException = new Error(`${code}: operation not permitted, rename 'a.tmp' -> 'a'`);
  err.code = code;
  return err;
}

describe('renameWithRetry (B5 Problem 5)', () => {
  it('retries a rename that fails twice with EPERM, then succeeds', async () => {
    const rename = vi
      .fn<(from: string, to: string) => Promise<void>>()
      .mockRejectedValueOnce(errno('EPERM'))
      .mockRejectedValueOnce(errno('EBUSY'))
      .mockResolvedValueOnce(undefined);
    await renameWithRetry('a.tmp', 'a', { renameImpl: rename, baseDelayMs: 1 });
    expect(rename).toHaveBeenCalledTimes(3);
    expect(rename).toHaveBeenLastCalledWith('a.tmp', 'a');
  });

  it('retries EACCES too', async () => {
    const rename = vi
      .fn<(from: string, to: string) => Promise<void>>()
      .mockRejectedValueOnce(errno('EACCES'))
      .mockResolvedValueOnce(undefined);
    await renameWithRetry('a.tmp', 'a', { renameImpl: rename, baseDelayMs: 1 });
    expect(rename).toHaveBeenCalledTimes(2);
  });

  it('still rejects when every attempt is refused', async () => {
    const rename = vi.fn<(from: string, to: string) => Promise<void>>().mockRejectedValue(errno('EPERM'));
    await expect(renameWithRetry('a.tmp', 'a', { renameImpl: rename, attempts: 4, baseDelayMs: 1 })).rejects.toThrow(
      /EPERM/,
    );
    expect(rename).toHaveBeenCalledTimes(4);
  });

  it('does not retry an error a wait cannot fix (ENOENT)', async () => {
    const rename = vi.fn<(from: string, to: string) => Promise<void>>().mockRejectedValue(errno('ENOENT'));
    await expect(renameWithRetry('a.tmp', 'a', { renameImpl: rename, baseDelayMs: 1 })).rejects.toThrow(/ENOENT/);
    expect(rename).toHaveBeenCalledTimes(1);
  });

  it('backs off: the waits grow with each attempt', async () => {
    vi.useFakeTimers();
    try {
      const calls: number[] = [];
      const rename = vi.fn(async () => {
        calls.push(Date.now());
        if (calls.length < 3) throw errno('EPERM');
      });
      const done = renameWithRetry('a.tmp', 'a', { renameImpl: rename, baseDelayMs: 50 });
      await vi.runAllTimersAsync();
      await done;
      expect(calls).toHaveLength(3);
      expect(calls[1] - calls[0]).toBe(50);
      expect(calls[2] - calls[1]).toBe(100);
    } finally {
      vi.useRealTimers();
    }
  });
  it('with a time budget: stops when the next wait would pass it (T144)', async () => {
    vi.useFakeTimers();
    try {
      const rename = vi.fn<(from: string, to: string) => Promise<void>>().mockRejectedValue(errno('EPERM'));
      const done = renameWithRetry('a.tmp', 'a', { renameImpl: rename, budgetMs: 300, baseDelayMs: 50, maxDelayMs: 100 }).catch(
        (e: unknown) => e,
      );
      await vi.runAllTimersAsync();
      expect(((await done) as NodeJS.ErrnoException).code).toBe('EPERM');
      // waits 50 + 100 + 100 = 250; a fourth 100 would pass 300.
      expect(rename).toHaveBeenCalledTimes(4);
    } finally {
      vi.useRealTimers();
    }
  });

  it('with a time budget: succeeds after more than the default eight tries', async () => {
    let n = 0;
    const rename = vi.fn(async () => {
      n += 1;
      if (n < 12) throw errno('EBUSY');
    });
    await renameWithRetry('a.tmp', 'a', { renameImpl: rename, budgetMs: 2000, baseDelayMs: 1, maxDelayMs: 2 });
    expect(rename).toHaveBeenCalledTimes(12);
  });
});
