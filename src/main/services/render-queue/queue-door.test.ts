// T23: the app's own Remotion work goes through the queue door: builder stills
// as light jobs, media renders as heavy ones, each against a fake queue, and a
// failure reaches the feature that asked. Work asked for inside a queue job
// runs in that job's slot instead of queueing behind itself.

import { afterEach, describe, expect, it, vi } from 'vitest';
import type { AttachedSpec } from './attached-jobs';
import type { RunInQueueOptions } from './queued-work';

const renderStill = vi.fn(async () => {});
vi.mock('electron', () => ({ nativeImage: {} }));
vi.mock('@remotion/renderer', () => ({
  renderStill: (...a: unknown[]) => (renderStill as unknown as (...x: unknown[]) => Promise<void>)(...a),
  makeCancelSignal: () => ({ cancel: () => {}, cancelSignal: () => {} }),
  selectComposition: vi.fn(),
}));
vi.mock('../../utils/paths', () => ({ getRemotionBinariesDir: () => null }));

const { runQueued, setQueuedRunnerForTests } = await import('./queue-door');
const { runInJob } = await import('./job-context');
const { renderPreparedFrames } = await import('../tsx-builder/render-prepared-frames');
const { renderPreparedInOrder } = await import('../tsx-builder/build-in-order');
const { renderTsxToMp4 } = await import('../media/remotion-render');

const asked: Array<{ spec: AttachedSpec; opts: RunInQueueOptions }> = [];
function fakeQueue(fail?: string) {
  setQueuedRunnerForTests(async (spec, body, opts) => {
    asked.push({ spec, opts });
    if (fail) throw new Error(fail);
    return body({ signal: new AbortController().signal, progress: () => {} });
  });
}

const prepared = {
  serveUrl: 'http://localhost:3100/b',
  composition: { id: 'Spin', width: 200, height: 100, fps: 30, durationInFrames: 60 },
  gl: 'swangle',
  inputProps: {},
  bundleCached: true,
  ms: { bundle: 0, select: 0 },
} as unknown as Parameters<typeof renderPreparedFrames>[0];

afterEach(() => {
  setQueuedRunnerForTests(null);
  asked.length = 0;
  renderStill.mockClear();
});

describe('the queue door (T23)', () => {
  it('builder stills are one light job labelled for the builder, then render', async () => {
    fakeQueue();
    const frames = await renderPreparedFrames(prepared, 'D:/out', [0, 30], { label: 'look' });
    expect(asked).toHaveLength(1);
    expect(asked[0].spec).toMatchObject({ kind: 'still', label: 'Builder stills: look', compositionId: 'Spin', outputPath: 'D:/out', width: 200, height: 100 });
    expect(asked[0].opts.source).toEqual({ source: 'tsx-creator' });
    expect(frames.map((f) => f.frame)).toEqual([0, 30]);
    expect(renderStill).toHaveBeenCalledTimes(2);
  });

  it('a builder check that the queue fails (or cancels) reports to the builder and renders nothing', async () => {
    fakeQueue('The render was cancelled from the render queue.');
    await expect(renderPreparedInOrder(prepared, 'D:/out', [5], { label: 'purity' })).rejects.toThrow('cancelled from the render queue');
    expect(asked[0].spec.kind).toBe('probe');
  });

  it('a media render is a heavy job; its failure reaches the caller', async () => {
    fakeQueue('Chromium crashed');
    await expect(renderTsxToMp4({ entryPath: 'D:\a\join.tsx', outputPath: 'D:/lib/joined.mp4', compositionId: 'join', width: 640, height: 360, fps: 30 })).rejects.toThrow('Chromium crashed');
    expect(asked[0].spec).toMatchObject({ kind: 'render', label: 'joined.mp4', filePath: 'D:\a\join.tsx', outputPath: 'D:/lib/joined.mp4' });
    expect(asked[0].opts.source).toEqual({ source: 'agent' });
  });

  it('work asked for inside a queue job runs in that slot, never queueing behind itself', async () => {
    fakeQueue();
    const inner = await runInJob('job-1', () => runQueued({ kind: 'still', label: 'x', outputPath: 'o' }, async () => 'ran', { source: { source: 'studio' } }));
    expect(inner).toBe('ran');
    expect(asked).toHaveLength(0);
  });
});
