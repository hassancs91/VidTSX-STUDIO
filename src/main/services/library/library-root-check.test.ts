import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { execFileSync } from 'child_process';
import fs from 'fs/promises';
import os from 'os';
import path from 'path';
import { checkLibraryFolder, cleanFolderPath, createLibraryFolder } from './library-root-check';

let tmp: string;
let current: string;
const plenty = { freeBytes: async () => 1e12 };
const at = (...parts: string[]) => path.join(tmp, ...parts);

beforeEach(async () => {
  tmp = await fs.realpath(await fs.mkdtemp(path.join(os.tmpdir(), 'vidtsx-root-check-')));
  current = at('current');
  await fs.mkdir(at('current', 'music'), { recursive: true });
  await fs.writeFile(at('current', 'music', 'a.mp3'), '12345');
});
afterEach(() => fs.rm(tmp, { recursive: true, force: true }));

describe('checkLibraryFolder', () => {
  it('offers the copy for an empty folder, with its size, and leaves the folder empty', async () => {
    await fs.mkdir(at('new'));
    expect(await checkLibraryFolder(at('new'), current, plenty)).toEqual({
      path: at('new'), kind: 'empty', copy: { files: 1, bytes: 5, links: 0 },
    });
    expect(await fs.readdir(at('new'))).toEqual([]);
    expect((await fs.readdir(tmp)).sort()).toEqual(['current', 'new']);
  });

  it('says when a folder does not exist, and does not make it', async () => {
    expect(await checkLibraryFolder(at('none'), current, plenty)).toEqual({ path: at('none'), kind: 'missing' });
    await expect(fs.stat(at('none'))).rejects.toThrow();
  });

  it('never offers a copy into a folder that has a library or other files', async () => {
    await fs.mkdir(at('lib', '.vidtsx'), { recursive: true });
    await fs.writeFile(at('lib', '.vidtsx', 'index.json'), '{}');
    await fs.mkdir(at('docs'));
    await fs.writeFile(at('docs', 'cv.txt'), '');
    expect(await checkLibraryFolder(at('lib'), current, plenty)).toEqual({ path: at('lib'), kind: 'library' });
    expect(await checkLibraryFolder(at('docs'), current, plenty)).toEqual({ path: at('docs'), kind: 'other' });
  });

  it('refuses the current folder, one inside it and one around it, also through a link', async () => {
    await fs.symlink(current, at('link'), 'junction');
    for (const [target, words] of [
      [current, 'already in this folder'],
      [at('link'), 'already in this folder'],
      [at('current', 'music'), 'inside the current library'],
      [at('link', 'sub'), 'inside the current library'],
      [tmp, 'current library is inside this folder'],
    ]) expect((await checkLibraryFolder(target, current, plenty)).problem, target).toContain(words);
  });

  it('refuses a file', async () => {
    expect((await checkLibraryFolder(at('current', 'music', 'a.mp3'), at('gone'), plenty)).problem).toContain('That is a file');
  });

  it.runIf(process.platform === 'win32')('refuses a folder Windows does not let us write to', async () => {
    await fs.mkdir(at('locked'));
    const user = os.userInfo().username;
    execFileSync('icacls', [at('locked'), '/deny', `${user}:(WD,AD)`], { stdio: 'ignore' });
    try {
      expect((await checkLibraryFolder(at('locked'), current, plenty)).problem).toContain("can't save files in this folder");
    } finally {
      execFileSync('icacls', [at('locked'), '/remove:d', user], { stdio: 'ignore' });
    }
  });

  it('says when the drive has too little space for the copy', async () => {
    await fs.mkdir(at('new'));
    const found = await checkLibraryFolder(at('new'), current, { freeBytes: async () => 5 });
    expect(found.problem).toBeUndefined();
    expect(found.copy?.problem).toContain('free space');
  });

  it('offers no copy when the current library is missing', async () => {
    await fs.mkdir(at('new'));
    expect(await checkLibraryFolder(at('new'), at('gone'), plenty)).toEqual({ path: at('new'), kind: 'empty' });
  });
});

describe('cleanFolderPath', () => {
  it('takes a pasted path in quotes', () => {
    expect(cleanFolderPath(`  "${path.join(tmp, 'x')}" `)).toEqual({ path: path.join(tmp, 'x') });
  });
  it.each(['', 'library', '..\\library', path.parse(os.tmpdir()).root, `${os.tmpdir()}${path.sep}${'x'.repeat(300)}`])('refuses %j', (input) => {
    expect(cleanFolderPath(input)).toHaveProperty('problem');
  });
  it.runIf(process.platform === 'win32').each(['\\library', 'D:library', 'D:\\a?b', 'D:\\a:b'])('refuses %j', (input) => {
    expect(cleanFolderPath(input)).toHaveProperty('problem');
  });
});

describe('createLibraryFolder', () => {
  it('makes the folder and its parents', async () => {
    expect(await createLibraryFolder(at('a', 'b'))).toBe(at('a', 'b'));
    expect((await fs.stat(at('a', 'b'))).isDirectory()).toBe(true);
  });
  it('says plainly when it cannot', async () => {
    await expect(createLibraryFolder(at('current', 'music', 'a.mp3', 'x'))).rejects.toThrow("couldn't be created");
  });
});
