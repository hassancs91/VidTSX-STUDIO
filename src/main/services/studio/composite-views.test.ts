// The timeline picture for the assistant's look: the pure numbers, and the
// render through the export path with the engine mocked.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { StudioProject } from '../../../shared/types/studio';

const renderStill = vi.fn();
const selectComposition = vi.fn();
const createExportEntry = vi.fn();
const bundleComposition = vi.fn();
const readFile = vi.fn();
const rm = vi.fn();
vi.mock('@remotion/renderer', () => ({ renderStill, selectComposition, makeCancelSignal: () => ({ cancel: () => undefined, cancelSignal: () => undefined }) }));
vi.mock('fs/promises', () => ({ default: { readFile, rm } }));
vi.mock('../../../logging/log-engine', () => ({
  logEngine: { createLogger: () => ({ info: () => undefined, warn: () => undefined, error: () => undefined }) },
}));
vi.mock('../../utils/paths', () => ({ getTempDir: () => 'tmp', ensureTempDir: async () => undefined, getRemotionBinariesDir: () => null }));
vi.mock('../media/ffmpeg-run', () => ({ runFfmpeg: vi.fn(), toFfmpegPath: (p: string) => p }));
vi.mock('../gl-backend-probe', () => ({ probeGlBackend: async () => ({ gl: 'angle' }) }));
vi.mock('../render-queue/queue-door', () => ({ runQueued: (_spec: unknown, body: (slot: { signal: AbortSignal }) => unknown) => body({ signal: new AbortController().signal }) }));
vi.mock('../render-queue/render-source', () => ({ renderSourceOr: (s: unknown) => s }));
vi.mock('../remotion-bundler', () => ({ bundleComposition, ensureAssetServerUrl: async () => 'http://127.0.0.1:1' }));
vi.mock('./export-entry', () => ({ createExportEntry }));

const { compositeFrameAt, compositeScale, renderCompositeViews } = await import('./composite-views');

const PROJECT = { id: 'p1', name: 'Demo' } as unknown as StudioProject;

beforeEach(() => {
  createExportEntry.mockReset().mockResolvedValue({ entryPath: 'entry.tsx', compositionId: 'Studio', width: 1920, height: 1080, fps: 30, durationInFrames: 300 });
  bundleComposition.mockReset().mockResolvedValue({ success: true, serveUrl: 'http://127.0.0.1:1/b', cached: true });
  selectComposition.mockReset().mockResolvedValue({ id: 'Studio' });
  renderStill.mockReset().mockResolvedValue(undefined);
  readFile.mockReset().mockResolvedValue(Buffer.from('JPEG'));
  rm.mockReset().mockResolvedValue(undefined);
});

describe('the numbers', () => {
  it('turns a moment into a frame inside the composition', () => {
    expect(compositeFrameAt(1.5, 30, 300)).toBe(45);
    expect(compositeFrameAt(99, 30, 300)).toBe(299);
    expect(compositeFrameAt(-1, 30, 300)).toBe(0);
    expect(compositeFrameAt(1, 30, 0)).toBe(0);
  });

  it('scales the longest side down to the look and never up', () => {
    expect(compositeScale(1920, 1080)).toBeCloseTo(0.4);
    expect(compositeScale(1080, 1920)).toBeCloseTo(0.4);
    expect(compositeScale(640, 360)).toBe(1);
  });
});

describe('renderCompositeViews', () => {
  it('renders one small JPEG per moment from the proxies, and removes its files', async () => {
    const pictures = await renderCompositeViews(PROJECT, [1, 2.5]);
    expect(pictures).toHaveLength(2);
    expect(createExportEntry.mock.calls[0][3]).toBe('proxy');
    expect(selectComposition).toHaveBeenCalledTimes(1);
    expect(renderStill.mock.calls.map((c) => c[0].frame)).toEqual([30, 75]);
    expect(renderStill.mock.calls[0][0]).toMatchObject({ imageFormat: 'jpeg', scale: 0.4 });
    expect(rm).toHaveBeenCalledTimes(2);
  });

  it('fails with a sentence when the timeline cannot be bundled, and renders nothing', async () => {
    bundleComposition.mockResolvedValue({ success: false, error: 'Shot "Title" has an error' });
    await expect(renderCompositeViews(PROJECT, [1])).rejects.toThrow('Bundling the timeline failed: Shot "Title" has an error');
    expect(renderStill).not.toHaveBeenCalled();
  });

  it('removes the file of a frame that failed, and stops when cancelled', async () => {
    renderStill.mockRejectedValueOnce(new Error('timeout'));
    await expect(renderCompositeViews(PROJECT, [1])).rejects.toThrow('timeout');
    expect(rm).toHaveBeenCalledTimes(1);
    const abort = new AbortController();
    abort.abort();
    await expect(renderCompositeViews(PROJECT, [1], abort.signal)).rejects.toThrow();
  });
});
