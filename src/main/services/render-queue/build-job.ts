// Turns a checked submit request into a new job record: a random UUID unless
// the caller brought its own id (agent renders), and the default output path
// in the videos folder unless the caller named one.

import { randomUUID } from 'crypto';
import type { RenderQueueJob, RenderQueueSubmitRequest } from '../../../shared/ipc/types';
import { defaultRenderOutputPath } from '../../../shared/render-output-path';

/** Where a job writes when the caller named no path: a video in the videos
 *  folder, or a PNG for a still (T15). */
export function defaultJobOutputPath(
  job: Pick<RenderQueueJob, 'compositionId' | 'codec' | 'kind'>,
  videosDir: string,
  now = new Date(),
): string {
  const video = defaultRenderOutputPath(job.compositionId, videosDir, job.codec, now);
  return job.kind === 'still' ? video.replace(/\.[a-z0-9]+$/i, '.png') : video;
}

/** A still always writes a PNG (T112): another extension becomes .png, a
 *  name without one gets .png added. */
export function stillOutputPath(outputPath: string): string {
  if (/\.png$/i.test(outputPath)) return outputPath;
  const ext = /\.[^./\\]+$/;
  return ext.test(outputPath) ? outputPath.replace(ext, '.png') : `${outputPath}.png`;
}

export function buildJob(req: RenderQueueSubmitRequest, videosDir: string, now: number): RenderQueueJob {
  return {
    id: req.id ?? randomUUID(),
    fileName: req.fileName,
    filePath: req.filePath,
    bundleUrl: req.bundleUrl,
    compositionId: req.compositionId,
    outputPath: req.outputPath === undefined
      ? defaultJobOutputPath(req, videosDir, new Date(now))
      : req.kind === 'still' ? stillOutputPath(req.outputPath) : req.outputPath,
    codec: req.codec,
    width: req.width,
    height: req.height,
    fps: req.fps,
    crf: req.crf,
    muted: req.muted,
    scale: req.scale,
    everyNthFrame: req.everyNthFrame,
    numberOfGifLoops: req.numberOfGifLoops,
    inputProps: req.inputProps,
    transparent: req.transparent,
    cpuUsage: req.cpuUsage,
    gpuBackend: req.gpuBackend,
    hardwareAcceleration: req.hardwareAcceleration,
    exportEngine: req.exportEngine,
    verifyAgainstEngine: req.verifyAgainstEngine,
    exportSource: req.exportSource,
    // 'app' (or nothing) is a window's render: Studio exports carry an engine.
    source: req.source && req.source !== 'app' ? req.source : req.exportEngine ? 'studio' : 'tsx-creator',
    priority: 1,
    kind: req.kind ?? 'render',
    ...(req.kind === 'still' ? { stillFrame: req.stillFrame ?? 0 } : {}),
    restarts: 0,
    status: 'queued',
    progress: 0,
    framesRendered: 0,
    totalFrames: 0,
    createdAt: now,
  };
}
