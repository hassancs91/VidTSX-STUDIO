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
vi.mock('../tone-audio-extractor', () => ({
  detectToneImport: () => false,
  extractToneAudio: vi.fn(),
}));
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

import { runRenderJob, type RenderJobSink } from './run-render-job';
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
