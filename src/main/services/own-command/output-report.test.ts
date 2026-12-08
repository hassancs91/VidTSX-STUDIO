// T133: a declared output is reported only when this run created or changed
// it; a file that was already in the folder is never handed over.
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import fs from 'fs/promises';
import os from 'os';
import path from 'path';
import { declaredOutput, fileTime } from './output-report';

let dir: string;
beforeEach(async () => {
  dir = await fs.mkdtemp(path.join(os.tmpdir(), 'vidtsx-output-report-'));
});
afterEach(async () => {
  await fs.rm(dir, { recursive: true, force: true });
});

describe('declaredOutput', () => {
  it('reports a file the run created', async () => {
    const file = path.join(dir, 'out.mp4');
    const before = await fileTime(file);
    expect(before).toBeNull();
    await fs.writeFile(file, 'video');
    expect(await declaredOutput(file, dir, before)).toEqual({ file, size: 5 });
  });

  it('reports a file that was there and that the run rewrote', async () => {
    const file = path.join(dir, 'out.mp4');
    await fs.writeFile(file, 'old');
    const old = new Date(Date.now() - 60_000);
    await fs.utimes(file, old, old);
    const before = await fileTime(file);
    await fs.writeFile(file, 'new video');
    expect(await declaredOutput(file, dir, before)).toEqual({ file, size: 9 });
  });

  it('refuses a file that was already there and that the run left alone, even a fresh one', async () => {
    const file = path.join(dir, 'secret.txt');
    await fs.writeFile(file, 'NOT-FOR-THE-DOOR');
    expect(await declaredOutput(file, dir, await fileTime(file))).toBeNull();
  });

  it('refuses a missing, empty or outside file', async () => {
    const started = null;
    expect(await declaredOutput(path.join(dir, 'none.mp4'), dir, started)).toBeNull();
    const empty = path.join(dir, 'empty.mp4');
    await fs.writeFile(empty, '');
    expect(await declaredOutput(empty, dir, started)).toBeNull();
    const sub = path.join(dir, 'sub');
    await fs.mkdir(sub);
    const outside = path.join(dir, 'outside.mp4');
    await fs.writeFile(outside, 'x');
    expect(await declaredOutput(outside, sub, started)).toBeNull();
  });
});
