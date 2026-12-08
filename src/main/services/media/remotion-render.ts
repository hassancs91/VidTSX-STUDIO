// A Remotion render driven from MAIN (W8 Stage 3): bundle a TSX entry, then
// `renderComposition` to H.264 — the same two services the render queue's
// handler calls, minus the renderer-owned queue row. The flow runner needs
// this because a run lives in main and cannot enqueue into the renderer's
// queue (agents plan §1.5); `caption_video` needs it because the bundled
// ffmpeg has no `subtitles` / `drawtext` filter, so burn-in is the caption
// composition rendered over the clip. Settings supply the timeout, GPU
// backend and hardware-acceleration defaults exactly as the handler does.
// The active render is registered in `getActiveJobs()` under its job id, so
// a cancel goes through `cancelRender` like every other render in the app.
//
// Since release 1.6 (T22/T23) every such render is a heavy job in the app's
// one render queue: it waits for the limit, shows on the Queue screen under
// the source it was started from (a flow, else the agent) and can be
// cancelled there.

import fs from 'fs/promises';
import path from 'path';
import { randomUUID } from 'crypto';
import { bundleComposition } from '../remotion-bundler';
import { cancelRender, renderComposition } from '../remotion-renderer';
import { getRenderDefaultGpuBackend, getRenderDefaultHardwareAcceleration, getRenderTimeoutSeconds } from '../settings';
import { withVersionAssets } from '../tsx-builder/version-assets';
import { renderSourceOr, type RenderSource } from '../render-queue/render-source';
import { eitherSignal, runQueued } from '../render-queue/queue-door';

export type RenderPhase = 'bundling' | 'rendering';

export interface RenderTsxOptions {
  /** The TSX file (a composition component) or a `registerRoot()` entry. */
  entryPath: string;
  /** True for a self-registering entry (the caption composition). */
  skipWrapper?: boolean;
  /** The composition id inside the bundle; the bundle's first one when absent. */
  compositionId?: string;
  outputPath: string;
  width?: number;
  height?: number;
  fps?: number;
  durationInFrames?: number;
  signal?: AbortSignal;
  onProgress?: (phase: RenderPhase, percent: number) => void;
  /** Fixed job id, so a caller can name the render before it starts. */
  jobId?: string;
  /** Who the Queue screen names when no flow wrapped the call (default: agent). */
  queueSource?: RenderSource;
}

export interface RenderTsxResult {
  outputPath: string;
  fileSize: number;
  width: number;
  height: number;
  fps: number;
  durationInFrames: number;
}

export interface RemotionRenderDeps {
  render(opts: RenderTsxOptions): Promise<RenderTsxResult>;
}

async function renderReal(opts: RenderTsxOptions, concurrency?: number): Promise<RenderTsxResult> {
  if (opts.signal?.aborted) throw new Error('Cancelled.');
  const bundle = await bundleComposition(opts.entryPath, {
    ...(opts.skipWrapper ? { skipWrapper: true } : {}),
    // The bundler reports 0–100 already (the first live run printed 600 %).
    onProgress: (percent) => opts.onProgress?.('bundling', Math.round(percent)),
  });
  if (!bundle.success || !bundle.serveUrl) throw new Error(bundle.error || 'Bundling failed.');
  if (opts.signal?.aborted) throw new Error('Cancelled.');

  const matched = opts.compositionId
    ? bundle.compositions?.find((c) => c.id === opts.compositionId)
    : bundle.compositions?.[0];
  const compositionId = opts.compositionId ?? matched?.id;
  if (!compositionId) throw new Error('The bundle registered no composition.');
  const width = opts.width ?? matched?.width ?? 1920;
  const height = opts.height ?? matched?.height ?? 1080;
  const fps = opts.fps ?? matched?.fps ?? 30;
  const durationInFrames = opts.durationInFrames ?? matched?.durationInFrames;

  const [timeoutSeconds, gpuBackend, hardwareAcceleration] = await Promise.all([
    getRenderTimeoutSeconds(),
    getRenderDefaultGpuBackend(),
    getRenderDefaultHardwareAcceleration(),
  ]);
  const jobId = opts.jobId ?? randomUUID();
  // A TSX builder version's files (vN.assets/), served from the bundle's server.
  const inputProps = opts.skipWrapper
    ? undefined
    : await withVersionAssets(opts.entryPath, new URL(bundle.serveUrl).origin, undefined);

  const done = new Promise<void>((resolve, reject) => {
    const onAbort = () => cancelRender(jobId);
    opts.signal?.addEventListener('abort', onAbort, { once: true });
    void renderComposition(
      {
        bundleUrl: bundle.serveUrl as string,
        compositionId,
        outputPath: opts.outputPath,
        codec: 'h264',
        width,
        height,
        fps,
        ...(durationInFrames !== undefined ? { durationInFrames } : {}),
        ...(inputProps ? { inputProps } : {}),
        gpuBackend,
        hardwareAcceleration,
        timeoutInMilliseconds: timeoutSeconds * 1000,
        ...(concurrency !== undefined ? { cpuUsage: concurrency } : {}),
      },
      (progress) => opts.onProgress?.('rendering', progress.percent),
      (complete) => {
        opts.signal?.removeEventListener('abort', onAbort);
        if (complete.success) resolve();
        else reject(new Error(opts.signal?.aborted ? 'Cancelled.' : complete.error || 'The render failed.'));
      },
      jobId,
    ).catch((err: unknown) => {
      opts.signal?.removeEventListener('abort', onAbort);
      reject(err instanceof Error ? err : new Error(String(err)));
    });
  });
  await done;
  const stat = await fs.stat(opts.outputPath);
  return { outputPath: opts.outputPath, fileSize: stat.size, width, height, fps, durationInFrames: durationInFrames ?? 0 };
}

/** The render as a heavy job in the queue; the queue's cancel aborts it. */
async function renderQueued(opts: RenderTsxOptions): Promise<RenderTsxResult> {
  return runQueued(
    {
      kind: 'render',
      label: path.basename(opts.outputPath),
      filePath: opts.entryPath,
      ...(opts.compositionId ? { compositionId: opts.compositionId } : {}),
      outputPath: opts.outputPath,
      ...(opts.width ? { width: opts.width } : {}),
      ...(opts.height ? { height: opts.height } : {}),
      ...(opts.fps ? { fps: opts.fps } : {}),
      ...(opts.jobId ? { id: opts.jobId } : {}),
    },
    (slot) =>
      renderReal(
        {
          ...opts,
          signal: eitherSignal(opts.signal, slot.signal),
          onProgress: (phase, percent) => {
            if (phase === 'rendering') slot.progress(percent);
            opts.onProgress?.(phase, percent);
          },
        },
        slot.concurrency,
      ),
    { source: renderSourceOr(opts.queueSource ?? { source: 'agent' }), ...(opts.signal ? { signal: opts.signal } : {}) },
  );
}

let deps: RemotionRenderDeps = { render: renderQueued };

/** Test seam: replace the bundle + render pair with a fake that writes the file. */
export function setRemotionRenderDepsForTests(next: RemotionRenderDeps | null): void {
  deps = next ?? { render: renderQueued };
}

/** Bundle and render one TSX entry to an MP4 at `outputPath`. */
export function renderTsxToMp4(opts: RenderTsxOptions): Promise<RenderTsxResult> {
  return deps.render(opts);
}
