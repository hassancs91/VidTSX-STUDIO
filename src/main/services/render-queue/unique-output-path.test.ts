// T96: a default output path never lands on another job's path or a file.
import { describe, it, expect } from 'vitest';
import fs from 'fs/promises';
import os from 'os';
import path from 'path';
import { uniqueOutputPath } from './unique-output-path';
import { defaultRenderOutputPath, safeFileStem } from '../../../shared/render-output-path';

describe('uniqueOutputPath', () => {
  it('keeps a free name as it is', async () => {
    expect(await uniqueOutputPath('D:/Videos/a.mp4', [], async () => false)).toBe('D:/Videos/a.mp4');
  });

  it('gives a default path that names an existing file a different name', async () => {
    const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'unique-output-'));
    try {
      const taken = path.join(dir, 'Intro.mp4');
      await fs.writeFile(taken, 'x');
      const next = await uniqueOutputPath(taken, []);
      expect(next).toBe(path.join(dir, 'Intro-2.mp4'));
    } finally {
      await fs.rm(dir, { recursive: true, force: true });
    }
  });

  it('steps around a path a queued job holds, whatever its case or slashes', async () => {
    const next = await uniqueOutputPath('D:/Videos/a.mp4', ['d:\\videos\\A.mp4', 'D:/Videos/a-2.mp4'], async () => false);
    expect(next).toBe('D:/Videos/a-3.mp4');
  });

  it('gives up with an error instead of looping for ever', async () => {
    await expect(uniqueOutputPath('D:/Videos/a.mp4', [], async () => true)).rejects.toThrow(/No free output name/);
  });
});

describe('defaultRenderOutputPath', () => {
  it('keeps a quoted, SQL-looking or dotted id inside the folder as plain text', () => {
    const p = defaultRenderOutputPath("../x\\..\\y'; DROP TABLE render_queue;--", 'D:/Videos', 'h264', new Date(Date.UTC(2026, 0, 1)));
    expect(p.startsWith('D:/Videos/')).toBe(true);
    expect(p.slice('D:/Videos/'.length)).not.toMatch(/[\\/]|\.\./);
  });

  it('names an id with nothing usable "render"', () => {
    expect(safeFileStem('../..')).toBe('render');
  });
});
