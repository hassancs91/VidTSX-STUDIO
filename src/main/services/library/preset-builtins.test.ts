import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import fs from 'fs/promises';
import os from 'os';
import path from 'path';

// Bug L1: Studio's first open lists presets from several places at once, so
// two ensureBuiltinPresets calls ran side by side, both copied the same
// presets, and one failed with EEXIST (a warn line on every fresh install).

const logger = vi.hoisted(() => ({ debug: vi.fn(), info: vi.fn(), warn: vi.fn(), error: vi.fn() }));
vi.mock('../../../logging/log-engine', () => ({ logEngine: { createLogger: () => logger } }));
vi.mock('electron', () => ({ app: { getPath: () => os.tmpdir(), isPackaged: false } }));

import { ensureBuiltinPresets } from './preset-builtins';

const BUILTIN_DIR = path.resolve(__dirname, '../../../../resources/presets');
const SHIPPED = ['course-lesson', 'talking-head-short', 'youtube-long-form'];

let tmpDir = '';

async function readLedgerIds(root: string): Promise<string[]> {
  const raw = JSON.parse(await fs.readFile(path.join(root, 'presets', '.seeded.json'), 'utf-8')) as { seeded: string[] };
  return [...raw.seeded].sort();
}

beforeAll(async () => {
  tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), 'vidtsx-preset-builtins-'));
});

afterAll(async () => {
  await fs.rm(tmpDir, { recursive: true, force: true });
});

beforeEach(() => {
  vi.restoreAllMocks();
  logger.warn.mockClear();
  logger.info.mockClear();
});

describe('ensureBuiltinPresets — concurrent first open (L1)', () => {
  it('two concurrent calls copy each preset once, warn nothing and record every id', async () => {
    const root = path.join(tmpDir, 'concurrent');
    await fs.mkdir(root, { recursive: true });
    const cp = vi.spyOn(fs, 'cp');

    const [a, b] = await Promise.all([ensureBuiltinPresets(root, BUILTIN_DIR), ensureBuiltinPresets(root, BUILTIN_DIR)]);

    expect(logger.warn).not.toHaveBeenCalled();
    const copiedDests = cp.mock.calls.map((call) => path.basename(String(call[1]))).sort();
    expect(copiedDests).toEqual(SHIPPED);
    expect([...a].sort()).toEqual(SHIPPED);
    expect([...b].sort()).toEqual(SHIPPED);
    expect(await readLedgerIds(root)).toEqual(SHIPPED);
    expect(logger.info).toHaveBeenCalledTimes(1); // one "Seeded built-in presets" line
    // The next call (not concurrent) has nothing left to do.
    expect(await ensureBuiltinPresets(root, BUILTIN_DIR)).toEqual([]);
  });

  it('a target another process created mid-copy (EEXIST) counts as seeded, not as a warning', async () => {
    const root = path.join(tmpDir, 'raced');
    await fs.mkdir(root, { recursive: true });
    const realCp = fs.cp.bind(fs);
    vi.spyOn(fs, 'cp').mockImplementation(async (source, dest, opts) => {
      if (path.basename(String(dest)) === 'course-lesson') {
        throw Object.assign(new Error(`EEXIST: file already exists, mkdir '${String(dest)}'`), { code: 'EEXIST' });
      }
      return realCp(source, dest, opts);
    });

    const copied = await ensureBuiltinPresets(root, BUILTIN_DIR);

    expect(logger.warn).not.toHaveBeenCalled();
    expect([...copied].sort()).toEqual(['talking-head-short', 'youtube-long-form']);
    expect(await readLedgerIds(root)).toEqual(SHIPPED);
  });

  it('a real copy failure still warns and leaves the id unseeded for the next launch', async () => {
    const root = path.join(tmpDir, 'broken');
    await fs.mkdir(root, { recursive: true });
    const realCp = fs.cp.bind(fs);
    vi.spyOn(fs, 'cp').mockImplementation(async (source, dest, opts) => {
      if (path.basename(String(dest)) === 'youtube-long-form') {
        throw Object.assign(new Error('EACCES: permission denied'), { code: 'EACCES' });
      }
      return realCp(source, dest, opts);
    });

    await ensureBuiltinPresets(root, BUILTIN_DIR);

    expect(logger.warn).toHaveBeenCalledTimes(1);
    expect(await readLedgerIds(root)).toEqual(['course-lesson', 'talking-head-short']);
  });
});
