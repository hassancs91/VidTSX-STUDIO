import { describe, it, expect } from 'vitest';
import { buildJob } from './build-job';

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
});
