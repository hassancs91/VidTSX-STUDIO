import { describe, expect, it } from 'vitest';
import { isLocalDrivePath } from './local-path';
import { checkDoorSubmit } from './submit-check';

describe('isLocalDrivePath (T123)', () => {
  it('accepts a full path on a drive letter (Windows) or a rooted path (elsewhere)', () => {
    expect(isLocalDrivePath('C:\\work\\shot.tsx', 'win32')).toBe(true);
    expect(isLocalDrivePath('d:/work/shot.tsx', 'win32')).toBe(true);
    expect(isLocalDrivePath('/home/me/shot.tsx', 'linux')).toBe(true);
  });

  it('refuses UNC and device paths in every spelling', () => {
    for (const p of [
      '\\\\fileserver\\share\\x.tsx',
      '//fileserver/share/x.tsx',
      '\\/fileserver/share/x.tsx',
      '/\\fileserver\\share\\x.tsx',
      '\\\\?\\UNC\\fileserver\\share\\x.tsx',
      '\\\\?\\C:\\x.tsx',
      '\\\\.\\C:\\x.tsx',
      '//?/UNC/fileserver/share/x.tsx',
    ]) {
      expect(isLocalDrivePath(p, 'win32'), p).toBe(false);
      expect(isLocalDrivePath(p, 'linux'), p).toBe(false);
    }
  });

  it('refuses relative, drive-relative and rooted-without-drive paths on Windows', () => {
    expect(isLocalDrivePath('shot.tsx', 'win32')).toBe(false);
    expect(isLocalDrivePath('C:shot.tsx', 'win32')).toBe(false);
    expect(isLocalDrivePath('\\work\\shot.tsx', 'win32')).toBe(false);
  });
});

describe.runIf(process.platform === 'win32')('checkDoorSubmit filePath (T123)', () => {
  it('refuses a network path with a message naming the field', () => {
    const r = checkDoorSubmit({ filePath: '\\\\fileserver\\share\\evil.tsx' });
    expect(r).toEqual({ ok: false, field: 'filePath', error: '"filePath" must be a full path to a file on a local drive of this computer, not a network path.' });
  });
  it('still takes a local path', () => {
    expect(checkDoorSubmit({ filePath: 'C:/work/shot.tsx' }).ok).toBe(true);
  });
});
