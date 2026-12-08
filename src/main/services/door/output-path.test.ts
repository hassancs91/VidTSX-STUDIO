import { describe, expect, it } from 'vitest';
import path from 'path';
import { checkOutputPath, isInside } from './output-path';

const outside = path.resolve('/box/Videos/VidTSX/outside');
const allowed = path.resolve('/work/repo');
const roots = { outside, allowed: [allowed] };

describe('checkOutputPath', () => {
  it('no path = the default name in the outside folder', () => {
    expect(checkOutputPath(undefined, 'h264', roots)).toEqual({ ok: true });
  });
  it('a relative name lands in the outside folder', () => {
    expect(checkOutputPath('sub/a.mp4', 'h264', roots)).toEqual({ ok: true, path: path.join(outside, 'sub', 'a.mp4') });
  });
  it('a path inside an allowed folder is kept', () => {
    expect(checkOutputPath(path.join(allowed, 'out', 'b.webm'), 'vp9', roots)).toEqual({ ok: true, path: path.join(allowed, 'out', 'b.webm') });
  });
  it.each([
    ['../escape.mp4'],
    ['sub/../../escape.mp4'],
    [path.resolve('/elsewhere/c.mp4')],
    [path.join(allowed, '..', 'sibling', 'd.mp4')],
    [path.resolve('/work/repo-evil/e.mp4')],
  ])('refuses %s (leaves the allowed folders)', (given) => {
    expect(checkOutputPath(given, 'h264', roots)).toMatchObject({ ok: false, error: expect.stringContaining('inside') });
  });
  it('refuses a wrong extension for the codec', () => {
    expect(checkOutputPath('a.mov', 'h264', roots)).toMatchObject({ ok: false, error: expect.stringContaining('.mp4') });
  });
  it('compares Windows paths without case', () => {
    expect(isInside('C:\\Box\\Out', 'c:\\box\\out\\a.mp4', 'win32')).toBe(true);
  });
});
