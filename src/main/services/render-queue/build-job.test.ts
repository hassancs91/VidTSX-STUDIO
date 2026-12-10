import { describe, it, expect } from 'vitest';
import { buildJob, stillOutputPath } from './build-job';

describe('a still always writes a PNG (T112)', () => {
  const base = { fileName: 's.tsx', filePath: 'D:/p/s.tsx', compositionId: 'S', codec: 'h264' as const, width: 640, height: 360, fps: 30 };
  it('keeps a .png path and changes any other extension to .png', () => {
    expect(stillOutputPath('D:/out/a.png')).toBe('D:/out/a.png');
    expect(stillOutputPath('D:/out/a.PNG')).toBe('D:/out/a.PNG');
    expect(stillOutputPath('D:/out/a.mp4')).toBe('D:/out/a.png');
    expect(stillOutputPath('D:\\my.folder\\shot.webm')).toBe('D:\\my.folder\\shot.png');
    expect(buildJob({ ...base, kind: 'still', outputPath: 'D:/out/s.mp4' }, 'D:/Videos', 1).outputPath).toBe('D:/out/s.png');
    // A video keeps the path it was given.
    expect(buildJob({ ...base, outputPath: 'D:/out/v.mp4' }, 'D:/Videos', 1).outputPath).toBe('D:/out/v.mp4');
  });
  it('adds .png to a name without an extension, also in a dotted folder', () => {
    expect(stillOutputPath('D:/my.folder/shot')).toBe('D:/my.folder/shot.png');
  });
});

describe('buildJob (T09: Studio export options)', () => {
  const base = { fileName: 'entry.tsx', filePath: 'D:/p/entry.tsx', compositionId: 'StudioTimeline', codec: 'h264' as const, width: 1920, height: 1080, fps: 30 };

  it('keeps the export engine, the verify engine and the draft source as sent', () => {
    const job = buildJob(
      { ...base, outputPath: 'D:/o.mp4', exportEngine: 'shot-composite', verifyAgainstEngine: 'remotion', exportSource: 'proxy' },
      'D:/Videos',
      1000,
    );
    expect(job).toMatchObject({ exportEngine: 'shot-composite', verifyAgainstEngine: 'remotion', exportSource: 'proxy', outputPath: 'D:/o.mp4', status: 'queued', restarts: 0 });
  });

  it('leaves the export fields empty for a plain render', () => {
    const job = buildJob(base, 'D:/Videos', 1000);
    expect(job.exportEngine).toBeUndefined();
    expect(job.verifyAgainstEngine).toBeUndefined();
    expect(job.exportSource).toBeUndefined();
    expect(job.outputPath.startsWith('D:/Videos') || job.outputPath.startsWith('D:\Videos')).toBe(true);
  });

  it('labels a window render by its screen: Studio when it has an export engine, else TSX Creator (T17)', () => {
    expect(buildJob(base, 'D:/Videos', 1).source).toBe('tsx-creator');
    expect(buildJob({ ...base, source: 'app' }, 'D:/Videos', 1).source).toBe('tsx-creator');
    expect(buildJob({ ...base, exportEngine: 'remotion' }, 'D:/Videos', 1).source).toBe('studio');
    expect(buildJob({ ...base, source: 'agent', exportEngine: 'remotion' }, 'D:/Videos', 1).source).toBe('agent');
  });

  it('a still is a light job with its frame, written as a PNG by default (T15)', () => {
    const still = buildJob({ ...base, kind: 'still', stillFrame: 12 }, 'D:/Videos', 1000);
    expect(still).toMatchObject({ kind: 'still', stillFrame: 12 });
    expect(still.outputPath.endsWith('.png')).toBe(true);
    expect(buildJob({ ...base, kind: 'still' }, 'D:/Videos', 1).stillFrame).toBe(0);
    expect(buildJob(base, 'D:/Videos', 1)).toMatchObject({ kind: 'render' });
    expect(buildJob(base, 'D:/Videos', 1).outputPath.endsWith('.mp4')).toBe(true);
  });
});
