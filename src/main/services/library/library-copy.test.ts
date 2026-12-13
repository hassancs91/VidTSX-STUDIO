import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import fs from 'fs/promises';
import os from 'os';
import path from 'path';
import { copyLibrary, readCopyMarker, type CopyLibraryOptions } from './library-copy';
import { readJournal } from './library-copy-journal';
import { listLibrary } from './library-listing';

let tmp: string;
let opts: CopyLibraryOptions;

const FILES: Record<string, string> = {
  '.vidtsx/index.json': '{"entries":{}}',
  'brands/acme/brand.json': '{"name":"Acme"}',
  'music/one.mp3': 'one',
  'music/deep/two.mp3': 'two two',
  'videos/empty.mp4': '',
};
const OLD_DATE = new Date('2025-03-04T05:06:07.891Z');

async function put(root: string, rel: string, text: string): Promise<void> {
  await fs.mkdir(path.dirname(path.join(root, rel)), { recursive: true });
  await fs.writeFile(path.join(root, rel), text);
}

/** Every file with its content, size and date. */
async function picture(root: string): Promise<Record<string, unknown>> {
  const { files } = await listLibrary(root);
  const out: Record<string, unknown> = {};
  for (const f of files.sort((a, b) => a.rel.localeCompare(b.rel))) {
    out[f.rel] = [await fs.readFile(path.join(root, f.rel), 'utf-8'), f.size, f.mtimeMs];
  }
  return out;
}

beforeEach(async () => {
  tmp = await fs.mkdtemp(path.join(os.tmpdir(), 'vidtsx-library-copy-'));
  opts = {
    from: path.join(tmp, 'old'),
    staging: path.join(tmp, 'new.vidtsx-copy'),
    journal: path.join(tmp, 'new.vidtsx-copy.journal'),
    id: 'copy-1',
    settle: false,
  };
  for (const [rel, text] of Object.entries(FILES)) {
    await put(opts.from, rel, text);
    await fs.utimes(path.join(opts.from, rel), OLD_DATE, OLD_DATE);
  }
  await fs.mkdir(path.join(opts.from, 'fonts'));
});
afterEach(() => fs.rm(tmp, { recursive: true, force: true }));

describe('copyLibrary', () => {
  it('copies every file, the index and empty folders, with their dates, and leaves the old library as it was', async () => {
    const before = await picture(opts.from);
    const result = await copyLibrary(opts);
    expect(result).toMatchObject({ filesDone: 5, filesTotal: 5, unsettled: [] });
    expect(await picture(opts.staging)).toEqual(before);
    expect((await fs.stat(path.join(opts.staging, 'fonts'))).isDirectory()).toBe(true);
    expect(await picture(opts.from)).toEqual(before);
    expect(await readCopyMarker(opts.staging)).toBe('copy-1');
    expect(await readCopyMarker(opts.from)).toBeNull();
  });

  it('stops halfway when the drive fails, then continues without copying the finished files again', async () => {
    const copied: string[] = [];
    let failAt = 3;
    const copyFile = async (from: string, to: string) => {
      if (copied.length + 1 === failAt) throw Object.assign(new Error('full'), { code: 'ENOSPC' });
      copied.push(path.basename(from));
      await fs.copyFile(from, to);
    };
    await expect(copyLibrary({ ...opts, copyFile })).rejects.toThrow('full');
    expect(copied).toHaveLength(2);
    expect((await readJournal(opts.journal)).size).toBe(2);

    failAt = 0;
    const result = await copyLibrary({ ...opts, copyFile });
    expect(result.filesDone).toBe(5);
    expect(copied).toHaveLength(5); // three more, none twice
    expect(await picture(opts.staging)).toEqual(await picture(opts.from));
  });

  it('stops when asked', async () => {
    const abort = new AbortController();
    await expect(copyLibrary({
      ...opts, signal: abort.signal, onProgress: (p) => { if (p.filesDone === 1) abort.abort(); },
    })).rejects.toThrow();
    expect((await readJournal(opts.journal)).size).toBe(1);
  });

  it('refuses a copy whose bytes differ, after a second try', async () => {
    let tries = 0;
    const copyFile = async (from: string, to: string) => {
      await fs.copyFile(from, to);
      if (!from.endsWith('one.mp3')) return;
      tries += 1;
      await fs.writeFile(to, 'onE'); // same size, one byte wrong
      await fs.utimes(to, OLD_DATE, OLD_DATE);
    };
    await expect(copyLibrary({ ...opts, copyFile })).rejects.toThrow("one.mp3 didn't match its original");
    expect(tries).toBe(2);
    expect((await readJournal(opts.journal)).has('music/one.mp3')).toBe(false);
  });

  it('leaves a file that changes meanwhile to the settling pass, which brings everything up to date', async () => {
    let touched = false;
    const copyFile = async (from: string, to: string) => {
      await fs.copyFile(from, to);
      if (!touched && from.endsWith('one.mp3')) {
        touched = true;
        await fs.writeFile(from, 'one, longer');
      }
    };
    expect((await copyLibrary({ ...opts, copyFile })).unsettled).toEqual(['music/one.mp3']);
    await put(opts.from, 'music/three.mp3', 'three');
    await fs.rm(path.join(opts.from, 'music/deep'), { recursive: true });

    await copyLibrary({ ...opts, settle: true });
    expect(await picture(opts.staging)).toEqual(await picture(opts.from));
    await expect(fs.stat(path.join(opts.staging, 'music/deep'))).rejects.toThrow();
  });

  it("never writes into a folder that isn't its own copy", async () => {
    await put(opts.staging, 'mine.txt', 'keep me');
    await expect(copyLibrary(opts)).rejects.toThrow('is already there');
    expect(await fs.readdir(opts.staging)).toEqual(['mine.txt']);
    expect(await fs.readFile(path.join(opts.staging, 'mine.txt'), 'utf-8')).toBe('keep me');
  });

  it('fails when the old library is gone instead of making an empty copy', async () => {
    await expect(copyLibrary({ ...opts, from: path.join(tmp, 'unplugged') })).rejects.toThrow();
    await expect(fs.stat(opts.staging)).rejects.toThrow();
  });

  it('counts links and does not follow them', async () => {
    await put(path.join(tmp, 'elsewhere'), 'big.mp4', 'big');
    await fs.symlink(path.join(tmp, 'elsewhere'), path.join(opts.from, 'link'), 'junction');
    expect((await copyLibrary(opts)).links).toBe(1);
    await expect(fs.lstat(path.join(opts.staging, 'link'))).rejects.toThrow();
  });
});

describe('readJournal', () => {
  it('skips a line a crash cut off', async () => {
    await copyLibrary(opts);
    await fs.appendFile(opts.journal, '\n{"rel":"music/on');
    expect((await readJournal(opts.journal)).size).toBe(5);
  });
});
