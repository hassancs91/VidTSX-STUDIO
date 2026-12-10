// A light job (T15): one still frame of a composition, written as a PNG.
// Same bundle path as a render (run-render-job.ts does the bundling), then
// Remotion's renderStill. A still has its own cancel signal, kept here by job
// id so the queue's Cancel stops it like a render.

import fs from 'fs/promises';
import path from 'path';
import { makeCancelSignal, renderStill, selectComposition } from '@remotion/renderer';
import { getRemotionBinariesDir } from '../../utils/paths';
import { resolveGpuBackend } from '../gl-backend-probe';
import { confinedBundleId } from '../confined-bundle';
import type { RenderGpuBackend } from '../../../shared/ipc/types';
import type { RenderJobOutcome, RenderJobSink } from './run-render-job';

const cancels = new Map<string, () => void>();

export interface StillRequest {
  jobId: string;
  serveUrl: string;
  compositionId: string;
  outputPath: string;
  frame: number;
  inputProps?: Record<string, unknown>;
  gpuBackend?: RenderGpuBackend;
  timeoutInMilliseconds: number;
}

/** The frame to render: inside the composition, whatever was asked. */
export function clampStillFrame(frame: number, durationInFrames: number): number {
  return Math.min(Math.max(0, Math.trunc(frame)), Math.max(0, durationInFrames - 1));
}

export async function renderQueuedStill(req: StillRequest, sink: RenderJobSink): Promise<RenderJobOutcome> {
  const { cancelSignal, cancel } = makeCancelSignal();
  cancels.set(req.jobId, cancel);
  try {
    const gl = await resolveGpuBackend(req.gpuBackend);
    // Door source keeps the browser's own fence (T127).
    const chromiumOptions = { disableWebSecurity: confinedBundleId(req.serveUrl) === null, ...(gl ? { gl } : {}) };
    const binariesDirectory = getRemotionBinariesDir() ?? undefined;
    const inputProps = req.inputProps ?? {};
    sink.progress(10, 'rendering', 'Rendering the still...');
    const composition = await selectComposition({
      serveUrl: req.serveUrl, id: req.compositionId, inputProps, chromiumOptions,
      timeoutInMilliseconds: req.timeoutInMilliseconds, binariesDirectory,
    });
    await fs.mkdir(path.dirname(req.outputPath), { recursive: true });
    await renderStill({
      composition, serveUrl: req.serveUrl, output: req.outputPath, frame: clampStillFrame(req.frame, composition.durationInFrames),
      inputProps, imageFormat: 'png', chromiumOptions, timeoutInMilliseconds: req.timeoutInMilliseconds, binariesDirectory, cancelSignal,
    });
    const { size } = await fs.stat(req.outputPath);
    sink.progress(100, 'rendering', undefined, 1, 1);
    return { success: true, outputPath: req.outputPath, fileSize: size };
  } finally {
    cancels.delete(req.jobId);
  }
}

/** Stop a running still; false when no still runs under that id. */
export function cancelStill(jobId: string): boolean {
  const cancel = cancels.get(jobId);
  if (!cancel) return false;
  cancel();
  return true;
}
