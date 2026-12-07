// Turns a checked submit request into a new job record: a random UUID unless
// the caller brought its own id (agent renders), and the default output path
// in the videos folder unless the caller named one.

import { randomUUID } from 'crypto';
import type { RenderQueueJob, RenderQueueSubmitRequest } from '../../../shared/ipc/types';
import { defaultRenderOutputPath } from '../../../shared/render-output-path';

export function buildJob(req: RenderQueueSubmitRequest, videosDir: string, now: number): RenderQueueJob {
  return {
    id: req.id ?? randomUUID(),
    fileName: req.fileName,
    filePath: req.filePath,
    bundleUrl: req.bundleUrl,
    compositionId: req.compositionId,
    outputPath: req.outputPath ?? defaultRenderOutputPath(req.compositionId, videosDir, req.codec, new Date(now)),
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
    restarts: 0,
    status: 'queued',
    progress: 0,
    framesRendered: 0,
    totalFrames: 0,
    createdAt: now,
  };
}
