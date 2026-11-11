import { describe, it, expect, vi, beforeEach } from 'vitest';

// Q1: bundling progress reached the Queue ×100 ("Bundling... 5125%").
// Remotion's bundle() reports 0–100, and every render phase uses 0–100, so a
// bundling tick must arrive as 0–100 too, on both bundling paths.

const bundleComposition = vi.fn();
const isCaptionComposition = vi.fn();

vi.mock('electron', () => ({ shell: { openPath: vi.fn(), showItemInFolder: vi.fn() } }));
vi.mock('../../logging/log-engine', () => ({
  logEngine: { createLogger: () => ({ debug: vi.fn(), info: vi.fn(), warn: vi.fn(), error: vi.fn() }) },
}));
vi.mock('../services/remotion-renderer', () => ({
  renderComposition: vi.fn(),
  cancelRender: vi.fn(),
  getActiveJobs: vi.fn(() => []),
}));
vi.mock('../services/render-queue-db', () => ({
  listQueueJobs: vi.fn(),
  saveQueueJobs: vi.fn(),
  listHistoryEntries: vi.fn(),
  appendHistoryEntry: vi.fn(),
}));
vi.mock('../services/remotion-bundler', () => ({
  bundleComposition: (...args: unknown[]) => bundleComposition(...args),
  getBundlerPort: () => 3100,
}));
vi.mock('../services/tone-audio-extractor', () => ({
  detectToneImport: () => false,
  extractToneAudio: vi.fn(),
}));
vi.mock('../services/caption-composition', () => ({
  isCaptionComposition: (id: string) => isCaptionComposition(id),
  isBurnInComposition: () => false,
  extractStyleIdFromCompositionId: () => 'style',
  createCaptionEntry: async () => ({ entryPath: 'caption-entry.tsx', cleanup: async () => {} }),
}));
vi.mock('../services/thumbnail-generator', () => ({ generateThumbnail: vi.fn() }));
vi.mock('../services/settings', () => ({
  getOutputFolder: vi.fn(),
  getRenderTimeoutSeconds: vi.fn(async () => 600),
  getRenderDefaultCpuUsage: vi.fn(),
  getRenderDefaultGpuBackend: vi.fn(),
  getRenderDefaultHardwareAcceleration: vi.fn(),
}));
vi.mock('../services/studio/export-engines', () => ({
  cancelStudioExport: vi.fn(() => false),
  readExportContext: vi.fn(),
  runStudioExport: vi.fn(),
}));
vi.mock('../services/tsx-builder/version-assets', () => ({
  withVersionAssets: vi.fn(async (_p: string, _o: string | null, props: unknown) => props),
}));

import { handleRenderStart } from './render-handlers';
import { IPC } from '../../shared/ipc/channels';
import type { IpcMainInvokeEvent } from 'electron';

interface Sent {
  channel: string;
  payload: { phase?: string; percent?: number; success?: boolean };
}

function fakeEvent(sent: Sent[]): IpcMainInvokeEvent {
  const sender = {
    isDestroyed: () => false,
    send: (channel: string, payload: Sent['payload']) => sent.push({ channel, payload }),
  };
  return { sender } as unknown as IpcMainInvokeEvent;
}

async function bundlingPercents(compositionId: string): Promise<number[]> {
  const sent: Sent[] = [];
  bundleComposition.mockImplementation(
    async (_entry: string, opts?: { onProgress?: (p: number) => void }) => {
      // What Remotion's bundle() emits: 0–100.
      for (const p of [0, 37.5, 51.25, 100]) opts?.onProgress?.(p);
      return { success: false, error: 'stop here' };
    },
  );
  const res = await handleRenderStart(fakeEvent(sent), {
    filePath: 'D:/nowhere/comp.tsx',
    compositionId,
    outputPath: 'D:/nowhere/out.mp4',
    codec: 'h264',
    width: 1920,
    height: 1080,
    fps: 30,
  } as Parameters<typeof handleRenderStart>[1]);
  expect(res.success).toBe(true);
  await vi.waitFor(() => {
    expect(sent.some((s) => s.channel === IPC.RENDER_COMPLETE)).toBe(true);
  });
  return sent
    .filter((s) => s.channel === IPC.RENDER_PROGRESS && s.payload.phase === 'bundling')
    .map((s) => s.payload.percent ?? -1);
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
});
