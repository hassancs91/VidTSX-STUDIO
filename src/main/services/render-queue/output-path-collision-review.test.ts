// Review T12 (worker 26): two jobs of the same composition queued within one
// second get the SAME default output path (the timestamp stops at seconds), so
// the second render silently overwrites the first one's finished file while
// both rows say "done". The composition id also goes into the file name
// unchecked, so path parts in it escape the videos folder. Expected failures
// until the fix task lands.

import { describe, it, expect } from 'vitest';
import { buildJob } from './build-job';

describe('default output path (review T12)', () => {
  const req = { fileName: 'a.tsx', filePath: 'D:/p/a.tsx', compositionId: 'Intro', codec: 'h264' as const, width: 640, height: 360, fps: 30 };

  it.fails('two jobs of one composition added 400 ms apart never share an output file', () => {
    const t = Date.UTC(2026, 11, 7, 12, 0, 0, 100);
    const first = buildJob(req, 'D:/Videos', t);
    const second = buildJob(req, 'D:/Videos', t + 400);
    expect(second.outputPath).not.toBe(first.outputPath);
  });

  it.fails('a composition id with path parts never puts the output outside the videos folder', () => {
    const job = buildJob({ ...req, compositionId: '../../Windows/evil' }, 'D:/Videos', Date.UTC(2026, 11, 7));
    expect(job.outputPath).not.toContain('..');
  });
});
