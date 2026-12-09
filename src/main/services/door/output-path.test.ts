import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { mkdirSync, mkdtempSync, realpathSync, rmSync, symlinkSync } from 'fs';
import os from 'os';
import path from 'path';
import { checkOutputPath, isInside } from './output-path';
import { shortPathOf } from '../../utils/short-path-for-tests';

const outside = path.resolve('/box/Videos/VidTSX/outside');
const allowed = path.resolve('/work/repo');
const roots = { outside, allowed: [allowed] };
// The fake roots do not exist; their real form is the path itself.
const asIs = async (p: string) => path.resolve(p);

describe('checkOutputPath', () => {
  it('no path = the default name in the outside folder', async () => {
    expect(await checkOutputPath(undefined, 'h264', roots, asIs)).toEqual({ ok: true });
  });
  it('a relative name lands in the outside folder', async () => {
    expect(await checkOutputPath('sub/a.mp4', 'h264', roots, asIs)).toEqual({ ok: true, path: path.join(outside, 'sub', 'a.mp4') });
  });
  it('a path inside an allowed folder is kept', async () => {
    expect(await checkOutputPath(path.join(allowed, 'out', 'b.webm'), 'vp9', roots, asIs)).toEqual({ ok: true, path: path.join(allowed, 'out', 'b.webm') });
  });
  it.each([
    ['../escape.mp4'],
    ['sub/../../escape.mp4'],
    [path.resolve('/elsewhere/c.mp4')],
    [path.join(allowed, '..', 'sibling', 'd.mp4')],
    [path.resolve('/work/repo-evil/e.mp4')],
  ])('refuses %s (leaves the allowed folders)', async (given) => {
    expect(await checkOutputPath(given, 'h264', roots, asIs)).toMatchObject({ ok: false, error: expect.stringContaining('inside') });
  });
  it('refuses a wrong extension for the codec', async () => {
    expect(await checkOutputPath('a.mov', 'h264', roots, asIs)).toMatchObject({ ok: false, error: expect.stringContaining('.mp4') });
  });
  it('compares Windows paths without case', () => {
    expect(isInside('C:\\Box\\Out', 'c:\\box\\out\\a.mp4', 'win32')).toBe(true);
  });
});

// T146: containment on the real disk, both sides in their real form.
describe('checkOutputPath on real folders', () => {
  let root = '';
  let realOutside = '';
  beforeAll(() => {
    root = realpathSync.native(mkdtempSync(path.join(os.tmpdir(), 'door-output-path-')));
    realOutside = path.join(root, 'outside-folder');
    mkdirSync(realOutside);
    mkdirSync(path.join(root, 'elsewhere-folder'));
  });
  afterAll(() => rmSync(root, { recursive: true, force: true }));

  it('takes the 8.3 short spelling of the outside folder as that folder, and gives the long path back', async (ctx) => {
    const short = shortPathOf(realOutside);
    if (!short) return ctx.skip(); // Not Windows, or no 8.3 names on this volume.
    expect(await checkOutputPath(path.join(short, 'a.mp4'), 'h264', { outside: realOutside, allowed: [] })).toEqual({ ok: true, path: path.join(realOutside, 'a.mp4') });
    expect(await checkOutputPath(path.join(realOutside, 'b.mp4'), 'h264', { outside: short, allowed: [] })).toEqual({ ok: true, path: path.join(realOutside, 'b.mp4') });
  });

  it('still refuses the short spelling of a folder that is not allowed', async (ctx) => {
    const short = shortPathOf(path.join(root, 'elsewhere-folder'));
    if (!short) return ctx.skip();
    expect(await checkOutputPath(path.join(short, 'a.mp4'), 'h264', { outside: realOutside, allowed: [] })).toMatchObject({ ok: false });
  });

  it('refuses a path through a junction that leads out of the outside folder', async () => {
    const link = path.join(realOutside, 'jump');
    symlinkSync(path.join(root, 'elsewhere-folder'), link, 'junction');
    expect(await checkOutputPath(path.join(link, 'a.mp4'), 'h264', { outside: realOutside, allowed: [] })).toMatchObject({ ok: false, error: expect.stringContaining('inside') });
  });
});
