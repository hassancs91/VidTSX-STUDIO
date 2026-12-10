import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { mkdirSync, mkdtempSync, rmSync, symlinkSync, unlinkSync } from 'fs';
import os from 'os';
import path from 'path';
import { checkCommandFolder, isInside, NOT_ALLOWED } from './folder-match';

let root = '';
let allowed = '';
let other = '';
let link = '';

beforeAll(() => {
  root = mkdtempSync(path.join(os.tmpdir(), 'vidtsx-folders-'));
  allowed = path.join(root, 'Allowed');
  other = path.join(root, 'other');
  mkdirSync(path.join(allowed, 'sub'), { recursive: true });
  mkdirSync(other, { recursive: true });
  link = path.join(allowed, 'escape');
  // A junction inside the allowed folder that leads outside it.
  symlinkSync(other, link, 'junction');
});

afterAll(() => {
  unlinkSync(link); // Remove the junction itself first, never what it points at.
  rmSync(root, { recursive: true, force: true });
});

describe('checkCommandFolder', () => {
  it('allows a listed folder and folders below it, whatever the case or trailing slash', async () => {
    expect(await checkCommandFolder(allowed, [allowed])).toMatchObject({ ok: true });
    expect(await checkCommandFolder(path.join(allowed, 'sub'), [allowed + path.sep])).toMatchObject({ ok: true });
    if (process.platform === 'win32') {
      expect(await checkCommandFolder(allowed.toUpperCase(), [allowed.toLowerCase()])).toMatchObject({ ok: true });
    }
  });

  it('refuses a folder not on the list, and an empty list allows nothing', async () => {
    expect(await checkCommandFolder(other, [allowed])).toEqual({ ok: false, error: NOT_ALLOWED });
    expect(await checkCommandFolder(allowed, [])).toEqual({ ok: false, error: NOT_ALLOWED });
  });

  it('refuses any path that climbs with ..', async () => {
    expect(await checkCommandFolder(path.join(allowed, '..', 'other'), [allowed])).toEqual({ ok: false, error: NOT_ALLOWED });
    expect(await checkCommandFolder(`${allowed}\\sub\\..`, [allowed])).toEqual({ ok: false, error: NOT_ALLOWED });
    expect(await checkCommandFolder(`${allowed}/sub/../sub`, [allowed])).toEqual({ ok: false, error: NOT_ALLOWED });
  });

  it('follows junctions: one inside the list that leads outside is refused', async () => {
    expect(await checkCommandFolder(link, [allowed])).toEqual({ ok: false, error: NOT_ALLOWED });
  });

  it('a listed folder reached through a junction is matched by its real place', async () => {
    expect(await checkCommandFolder(other, [link])).toMatchObject({ ok: true });
  });

  it('refuses missing folders, files, relative and network paths', async () => {
    expect((await checkCommandFolder(path.join(allowed, 'nope'), [allowed])).ok).toBe(false);
    expect((await checkCommandFolder('relative\\dir', [allowed])).ok).toBe(false);
    expect((await checkCommandFolder('\\\\host\\share\\x', [allowed])).ok).toBe(false);
    expect((await checkCommandFolder(42, [allowed])).ok).toBe(false);
  });
});

describe('isInside', () => {
  it('compares without case on Windows and never matches a sibling with the same prefix', () => {
    expect(isInside('C:\\A\\b', 'c:\\a', 'win32')).toBe(true);
    expect(isInside('C:\\Ab', 'C:\\A', 'win32')).toBe(false);
    expect(isInside('/a/B', '/a/b', 'linux')).toBe(false);
  });
});
