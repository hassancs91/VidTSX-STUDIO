import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import fs from 'fs/promises';
import os from 'os';
import path from 'path';

const { logError } = vi.hoisted(() => ({ logError: vi.fn() }));
vi.mock('../../logging/log-engine', () => ({
  logEngine: { createLogger: () => ({ info: vi.fn(), warn: vi.fn(), error: logError, debug: vi.fn() }) },
}));

import { AtomicWriteError, writeJsonFileAtomic } from './atomic-json-write';

function errno(code: string): NodeJS.ErrnoException {
  const err: NodeJS.ErrnoException = new Error(`${code}: operation not permitted, rename`);
  err.code = code;
  return err;
}

let dir = '';
beforeEach(async () => {
  dir = await fs.mkdtemp(path.join(os.tmpdir(), 'atomic-json-'));
  logError.mockClear();
});
afterEach(async () => {
  await fs.rm(dir, { recursive: true, force: true });
});

async function tmpFiles(): Promise<string[]> {
  return (await fs.readdir(dir)).filter((f) => f.endsWith('.tmp'));
}

describe('writeJsonFileAtomic (T144)', () => {
  it('writes the JSON, making the folder, and leaves no temp file', async () => {
    const file = path.join(dir, 'sub', 'a.json');
    await writeJsonFileAtomic(file, { a: 1 });
    expect(JSON.parse(await fs.readFile(file, 'utf-8'))).toEqual({ a: 1 });
    expect((await fs.readdir(path.dirname(file))).filter((f) => f.endsWith('.tmp'))).toEqual([]);
  });

  it('replaces an existing file', async () => {
    const file = path.join(dir, 'a.json');
    await writeJsonFileAtomic(file, { v: 1 });
    await writeJsonFileAtomic(file, { v: 2 });
    expect(JSON.parse(await fs.readFile(file, 'utf-8'))).toEqual({ v: 2 });
  });

  it('retries a few lock refusals, then succeeds', async () => {
    const file = path.join(dir, 'a.json');
    let calls = 0;
    const renameImpl = vi.fn(async (from: string, to: string) => {
      calls += 1;
      if (calls <= 6) throw errno(calls % 3 === 0 ? 'EACCES' : calls % 2 === 0 ? 'EBUSY' : 'EPERM');
      await fs.rename(from, to);
    });
    await writeJsonFileAtomic(file, { ok: true }, { renameImpl });
    expect(renameImpl).toHaveBeenCalledTimes(7);
    expect(JSON.parse(await fs.readFile(file, 'utf-8'))).toEqual({ ok: true });
    expect(await tmpFiles()).toEqual([]);
  });

  it('on a lock that never clears: removes the temp file, keeps the old file, throws a clear error, logs detail', async () => {
    const file = path.join(dir, 'a.json');
    await fs.writeFile(file, JSON.stringify({ old: true }));
    const renameImpl = vi.fn(async () => {
      throw errno('EPERM');
    });
    const started = Date.now();
    const err = await writeJsonFileAtomic(file, { new: true }, { renameImpl, budgetMs: 300 }).catch((e: unknown) => e);
    expect(err).toBeInstanceOf(AtomicWriteError);
    expect((err as AtomicWriteError).message).toBe(
      'Could not save a.json: the file stayed locked by another program (EPERM). The previous version was kept.',
    );
    expect((err as AtomicWriteError).code).toBe('EPERM');
    expect(Date.now() - started).toBeLessThan(1000);
    expect(renameImpl.mock.calls.length).toBeGreaterThan(2);
    expect(await tmpFiles()).toEqual([]);
    expect(JSON.parse(await fs.readFile(file, 'utf-8'))).toEqual({ old: true });
    expect(logError).toHaveBeenCalledWith('Atomic JSON write failed', expect.objectContaining({ file, code: 'EPERM' }));
  });

  it('does not retry an error a wait cannot fix, and still cleans up', async () => {
    const file = path.join(dir, 'a.json');
    const renameImpl = vi.fn(async () => {
      throw errno('ENOSPC');
    });
    const err = await writeJsonFileAtomic(file, { x: 1 }, { renameImpl }).catch((e: unknown) => e);
    expect(renameImpl).toHaveBeenCalledTimes(1);
    expect((err as Error).message).toBe('Could not save a.json: the disk refused the write (ENOSPC). The previous version was kept.');
    expect(await tmpFiles()).toEqual([]);
  });

  it('keeps going for the whole budget, not a fixed count', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'Date'] });
    try {
      const file = path.join(dir, 'a.json');
      let firstTry = (): void => {};
      const tried = new Promise<void>((resolve) => {
        firstTry = resolve;
      });
      const renameImpl = vi.fn(async () => {
        firstTry();
        throw errno('EBUSY');
      });
      let settled = false;
      const done = writeJsonFileAtomic(file, {}, { renameImpl, budgetMs: 2000 })
        .catch((e: unknown) => e)
        .finally(() => {
          settled = true;
        });
      // The temp write is real I/O of unknown length: step the clock only once
      // the first rename was refused, or a slow disk uses up every step.
      await Promise.race([tried, done]);
      for (let i = 0; i < 200 && !settled; i += 1) {
        await new Promise((resolve) => setImmediate(resolve));
        await vi.advanceTimersByTimeAsync(50);
      }
      const err = await done;
      expect(err).toBeInstanceOf(AtomicWriteError);
      // 25, 50, ... 250 capped: waits fill ~2 s, far more than the old five tries.
      expect(renameImpl.mock.calls.length).toBeGreaterThanOrEqual(10);
    } finally {
      vi.useRealTimers();
    }
  });
});
