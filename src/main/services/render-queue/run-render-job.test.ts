import { describe, it, expect, vi, beforeEach } from 'vitest';

// Q1: bundling progress reached the Queue ×100 ("Bundling... 5125%").
// Remotion's bundle() reports 0–100, and every render phase uses 0–100, so a
// bundling tick must arrive as 0–100 too, on both bundling paths.

const bundleComposition = vi.fn();
const isCaptionComposition = vi.fn();

vi.mock('../../../logging/log-engine', () => ({
  logEngine: { createLogger: () => ({ debug: vi.fn(), info: vi.fn(), warn: vi.fn(), error: vi.fn() }) },
}));
vi.mock('../remotion-renderer', () => ({
  renderComposition: vi.fn(),
  cancelRender: vi.fn(),
  getActiveJobs: vi.fn(() => []),
}));
vi.mock('../remotion-bundler', () => ({
  bundleComposition: (...args: unknown[]) => bundleComposition(...args),
  getBundlerPort: () => 3100,
}));
const detectToneImport = vi.fn((_text: string) => false);
const extractToneAudio = vi.fn();
vi.mock('../tone-audio-extractor', () => ({
  detectToneImport: (text: string) => detectToneImport(text),
  extractToneAudio: (...args: unknown[]) => extractToneAudio(...args),
}));
// Door source (T127) is any file in a "door-sources" folder here.
vi.mock('../door-source-confine', () => ({ isDoorSourceEntry: (p: string) => p.includes('door-sources') }));
vi.mock('../caption-composition', () => ({
  isCaptionComposition: (id: string) => isCaptionComposition(id),
  isBurnInComposition: () => false,
  extractStyleIdFromCompositionId: () => 'style',
  createCaptionEntry: async () => ({ entryPath: 'caption-entry.tsx', cleanup: async () => {} }),
}));
vi.mock('../thumbnail-generator', () => ({ generateThumbnail: vi.fn() }));
vi.mock('../settings', () => ({
  getOutputFolder: vi.fn(),
  getRenderTimeoutSeconds: vi.fn(async () => 600),
  getRenderDefaultCpuUsage: vi.fn(),
  getRenderDefaultGpuBackend: vi.fn(),
  getRenderDefaultHardwareAcceleration: vi.fn(),
}));
vi.mock('../studio/export-engines', () => ({
  cancelStudioExport: vi.fn(() => false),
  readExportContext: vi.fn(),
  runStudioExport: vi.fn(),
}));
vi.mock('../tsx-builder/version-assets', () => ({
  withVersionAssets: vi.fn(async (_p: string, _o: string | null, props: unknown) => props),
}));

vi.mock('./queue-settings', () => ({ totalCores: () => 8 }));

import fs from 'fs';
import os from 'os';
import path from 'path';
import { DOOR_TONE_REFUSED, runRenderJob, type RenderJobSink } from './run-render-job';
import { renderComposition } from '../remotion-renderer';

function recordingSink(sent: Array<{ phase: string; percent: number }>): RenderJobSink {
  return {
    progress: (percent, phase) => sent.push({ phase, percent }),
    encoderResolved: vi.fn(),
    thumbnailReady: vi.fn(),
  };
}

async function bundlingPercents(compositionId: string): Promise<number[]> {
  const sent: Array<{ phase: string; percent: number }> = [];
  bundleComposition.mockImplementation(
    async (_entry: string, opts?: { onProgress?: (p: number) => void }) => {
      // What Remotion's bundle() emits: 0–100.
      for (const p of [0, 37.5, 51.25, 100]) opts?.onProgress?.(p);
      return { success: false, error: 'stop here' };
    },
  );
  const outcome = await runRenderJob(
    'job-1',
    {
      filePath: 'D:/nowhere/comp.tsx',
      compositionId,
      outputPath: 'D:/nowhere/out.mp4',
      codec: 'h264',
      width: 1920,
      height: 1080,
      fps: 30,
    },
    recordingSink(sent),
    () => false,
  );
  expect(outcome).toEqual({ success: false, error: 'stop here' });
  return sent.filter((s) => s.phase === 'bundling').map((s) => s.percent);
}

describe('render bundling progress (Q1)', () => {
  beforeEach(() => {
    bundleComposition.mockReset();
    isCaptionComposition.mockReset();
  });

  it('sends a TSX bundle tick as 0–100, not ×100', async () => {
    isCaptionComposition.mockReturnValue(false);
    const percents = await bundlingPercents('MyComp');
    expect(percents).toEqual([0, 0, 38, 51, 100]);
  });

  it('sends a caption bundle tick as 0–100, not ×100', async () => {
    isCaptionComposition.mockReturnValue(true);
    const percents = await bundlingPercents('caption-style-overlay');
    expect(percents).toEqual([0, 0, 38, 51, 100]);
  });

  it('does not start the render of a job cancelled while it bundled', async () => {
    isCaptionComposition.mockReturnValue(false);
    bundleComposition.mockResolvedValue({ success: true, serveUrl: 'http://localhost:3100/b', compositions: [] });
    const outcome = await runRenderJob(
      'job-2',
      { filePath: 'D:/nowhere/comp.tsx', compositionId: 'MyComp', outputPath: 'D:/o.mp4', codec: 'h264', width: 10, height: 10, fps: 30 },
      recordingSink([]),
      () => true,
    );
    expect(outcome).toEqual({ success: false, error: 'Cancelled' });
    expect(renderComposition).not.toHaveBeenCalled();
  });
});

describe('Studio export jobs (T09)', () => {
  beforeEach(async () => {
    bundleComposition.mockReset();
    isCaptionComposition.mockReset();
    isCaptionComposition.mockReturnValue(false);
    bundleComposition.mockResolvedValue({ success: true, serveUrl: 'http://localhost:3100/b', compositions: [] });
    const engines = await import('../studio/export-engines');
    vi.mocked(engines.runStudioExport).mockReset();
    vi.mocked(engines.readExportContext).mockReset();
  });

  const exportJob = {
    filePath: 'D:/proj/.cache/studio-entry.tsx',
    compositionId: 'StudioTimeline',
    outputPath: 'D:/out/My film.mp4',
    codec: 'h264' as const,
    width: 1920,
    height: 1080,
    fps: 30,
    crf: 20,
    scale: 0.5,
    cpuUsage: '50%',
    gpuBackend: 'swangle' as const,
    hardwareAcceleration: 'disable' as const,
  };

  for (const [engine, verify] of [['remotion', undefined], ['passthrough', 'remotion'], ['shot-composite', 'passthrough']] as const) {
    it(`hands the ${engine} engine its options unchanged`, async () => {
      const engines = await import('../studio/export-engines');
      const context = { project: { id: 'p1' }, entry: { entryPath: exportJob.filePath, durationInFrames: 90 } };
      vi.mocked(engines.readExportContext).mockResolvedValue(context as never);
      vi.mocked(engines.runStudioExport).mockResolvedValue({ outputPath: exportJob.outputPath, fileSize: 1234, reportPath: 'D:/out/r.json' });

      const outcome = await runRenderJob('job-x', { ...exportJob, exportEngine: engine, verifyAgainstEngine: verify }, recordingSink([]), () => false);

      expect(outcome).toEqual({ success: true, outputPath: exportJob.outputPath, fileSize: 1234, message: undefined, reportPath: 'D:/out/r.json' });
      expect(bundleComposition).toHaveBeenCalledWith(exportJob.filePath, expect.objectContaining({ isStudioExport: true }));
      expect(engines.readExportContext).toHaveBeenCalledWith(exportJob.filePath);
      const options = vi.mocked(engines.runStudioExport).mock.calls[0][0];
      expect(options).toMatchObject({
        jobId: 'job-x',
        engineId: engine,
        verifyAgainstEngine: verify,
        project: context.project,
        entry: context.entry,
        bundleUrl: 'http://localhost:3100/b',
        outputPath: exportJob.outputPath,
        render: { crf: 20, scale: 0.5, cpuUsage: '50%', gpuBackend: 'swangle', hardwareAcceleration: 'disable', timeoutInMilliseconds: 600_000 },
      });
      expect(renderComposition).not.toHaveBeenCalled();
    });
  }

  it('gives an export the smaller of its own CPU setting and its core share (T14)', async () => {
    const engines = await import('../studio/export-engines');
    vi.mocked(engines.readExportContext).mockResolvedValue({ project: { id: 'p1' }, entry: { entryPath: exportJob.filePath } } as never);
    vi.mocked(engines.runStudioExport).mockResolvedValue({ outputPath: exportJob.outputPath, fileSize: 1 });
    await runRenderJob('job-s', { ...exportJob, exportEngine: 'remotion' }, recordingSink([]), () => false, 3);
    // 50% of 8 cores = 4, share 3: 3 wins.
    expect(vi.mocked(engines.runStudioExport).mock.calls[0][0].render.cpuUsage).toBe(3);
    vi.mocked(engines.runStudioExport).mockClear();
    await runRenderJob('job-t', { ...exportJob, cpuUsage: '25%', exportEngine: 'remotion' }, recordingSink([]), () => false, 3);
    // 25% of 8 = 2, lower than the share: the job's own setting stays.
    expect(vi.mocked(engines.runStudioExport).mock.calls[0][0].render.cpuUsage).toBe(2);
  });

  it('refuses an export whose context file is gone, in plain words', async () => {
    const engines = await import('../studio/export-engines');
    vi.mocked(engines.readExportContext).mockResolvedValue(null);
    const outcome = await runRenderJob('job-y', { ...exportJob, exportEngine: 'remotion' }, recordingSink([]), () => false);
    expect(outcome).toEqual({ success: false, error: 'This export was prepared by an older version. Open the project and export again.' });
    expect(engines.runStudioExport).not.toHaveBeenCalled();
  });

  it('reports an engine failure as the job error', async () => {
    const engines = await import('../studio/export-engines');
    vi.mocked(engines.readExportContext).mockResolvedValue({ project: {}, entry: {} } as never);
    vi.mocked(engines.runStudioExport).mockRejectedValue(new Error('Could not create the output folder.'));
    const outcome = await runRenderJob('job-z', { ...exportJob, exportEngine: 'passthrough' }, recordingSink([]), () => false);
    expect(outcome).toEqual({ success: false, error: 'Could not create the output folder.' });
  });
});

describe('Tone.js sound for door source (T127)', () => {
  beforeEach(() => {
    bundleComposition.mockReset();
    isCaptionComposition.mockReturnValue(false);
    detectToneImport.mockReset();
    extractToneAudio.mockReset();
  });

  async function run(folder: string, usesTone: boolean) {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'tone-door-'));
    const file = path.join(dir, folder, 'shot.tsx');
    fs.mkdirSync(path.dirname(file));
    fs.writeFileSync(file, "import * as Tone from 'tone';");
    detectToneImport.mockReturnValue(usesTone);
    extractToneAudio.mockResolvedValue({ success: false, error: 'no' });
    bundleComposition.mockResolvedValue({ success: false, error: 'stop here' });
    try {
      return await runRenderJob('job-t', { filePath: file, compositionId: 'C', outputPath: path.join(dir, 'o.mp4'), codec: 'h264', width: 320, height: 180, fps: 30 },
        recordingSink([]), () => false);
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  }

  it('refuses door source that uses Tone.js, without opening the extraction window', async () => {
    expect(await run('door-sources', true)).toEqual({ success: false, error: DOOR_TONE_REFUSED });
    expect(extractToneAudio).not.toHaveBeenCalled();
    expect(bundleComposition).not.toHaveBeenCalled();
  });

  it('still extracts Tone.js sound for an in-app file', async () => {
    expect(await run('project', true)).toEqual({ success: false, error: 'stop here' });
    expect(extractToneAudio).toHaveBeenCalledTimes(1);
  });

  it('bundles door source without Tone.js as usual', async () => {
    expect(await run('door-sources', false)).toEqual({ success: false, error: 'stop here' });
    expect(extractToneAudio).not.toHaveBeenCalled();
  });
});
