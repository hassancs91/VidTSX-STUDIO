// Review T35, findings T123 and T124.
// T123: "filePath" takes a network (UNC) path, so the box opens a file on
// another machine (Windows sends the user's sign-in hash to it) and would
// bundle TSX nobody on the box wrote, with its own unchecked imports. PLAN
// step 5 says "a TSX file path on the box".
// T124: a caller-named output path silently replaces a file that is already
// there (another caller's render, or any video in an allowed folder).

import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import fs from 'fs/promises';
import { mkdtempSync, rmSync, writeFileSync, mkdirSync } from 'fs';
import os from 'os';
import path from 'path';
import { submitOutsideRender } from './submit-render';
import { fakeDoorQueue } from './fake-door-queue';

let dir: string;
beforeAll(() => {
  dir = mkdtempSync(path.join(os.tmpdir(), 'door-reach-'));
  writeFileSync(path.join(dir, 'shot.tsx'), "export const compositionConfig = { id: 'shot', width: 320, height: 180, fps: 30, durationInFrames: 30 };\nexport default () => null;\n");
  mkdirSync(path.join(dir, 'outside'), { recursive: true });
});
afterAll(() => rmSync(dir, { recursive: true, force: true }));
afterEach(() => vi.restoreAllMocks());

const deps = () => ({ queue: fakeDoorQueue().queue, folders: async () => ({ outside: path.join(dir, 'outside'), allowed: [] }) });

describe('door submit stays on the box (T123)', () => {
  it('refuses a network path without touching the network', async () => {
    const stat = vi.spyOn(fs, 'stat').mockRejectedValue(Object.assign(new Error('ENOENT'), { code: 'ENOENT' }));
    const outcome = await submitOutsideRender({ filePath: '\\\\fileserver.invalid\\share\\evil.tsx' }, 'test', deps());
    expect(outcome.ok).toBe(false);
    if (!outcome.ok) expect([outcome.status, outcome.field]).toEqual([400, 'filePath']);
    expect(stat).not.toHaveBeenCalled();
  });
});

describe('door submit never replaces an existing file (T124)', () => {
  const shot = () => path.join(dir, 'shot.tsx');

  it('does not write over a file already at the named output path', async () => {
    const existing = path.join(dir, 'outside', 'keep.mp4');
    writeFileSync(existing, "someone else's render");
    const outcome = await submitOutsideRender({ filePath: shot(), outputPath: 'keep.mp4' }, 'test', deps());
    expect(outcome.ok && path.resolve(outcome.job.outputPath).toLowerCase() === existing.toLowerCase()).toBe(false);
    expect(outcome).toMatchObject({ ok: false, status: 409, field: 'outputPath' });
  });

  it('refuses a path a waiting job will write, and takes a free one', async () => {
    const d = deps();
    const first = await submitOutsideRender({ filePath: shot(), outputPath: 'mine.mp4' }, 'a', d);
    expect(first.ok).toBe(true);
    const second = await submitOutsideRender({ filePath: shot(), outputPath: 'MINE.mp4' }, 'b', d);
    expect(second).toMatchObject({ ok: false, status: 409, field: 'outputPath' });
    if (!second.ok) expect(second.error).toContain('already exists or another job is writing');
  });

  it('lets only one of two submits racing for the same free path through', async () => {
    const d = deps();
    const both = await Promise.all([
      submitOutsideRender({ filePath: shot(), outputPath: 'race.mp4' }, 'a', d),
      submitOutsideRender({ filePath: shot(), outputPath: 'race.mp4' }, 'b', d),
    ]);
    expect(both.filter((o) => o.ok)).toHaveLength(1);
    expect(both.filter((o) => !o.ok && o.status === 409)).toHaveLength(1);
  });
});
