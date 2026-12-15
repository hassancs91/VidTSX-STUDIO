// One render, start to finish: Tone.js audio, bundling, then either a Studio
// export engine or a plain Remotion render. Resolves once the job has ended,
// whichever way. The scheduler is the only caller; it owns the job record and
// the events, this file owns the engine calls.

import fs from 'fs/promises';
import { renderComposition } from '../remotion-renderer';
import { bundleComposition, getBundlerPort } from '../remotion-bundler';
import { detectToneImport, extractToneAudio } from '../tone-audio-extractor';
import {
  isCaptionComposition,
  isBurnInComposition,
  extractStyleIdFromCompositionId,
  createCaptionEntry,
} from '../caption-composition';
import { generateThumbnail } from '../thumbnail-generator';
import {
  getRenderTimeoutSeconds,
  getRenderDefaultCpuUsage,
  getRenderDefaultGpuBackend,
  getRenderDefaultHardwareAcceleration,
} from '../settings';
import { readExportContext, runStudioExport } from '../studio/export-engines';
import { renderCpuUsageConcurrency } from '../../../shared/render-cpu-usage';
import { clampPercent } from '../../../shared/render-percent';
import { withVersionAssets } from '../tsx-builder/version-assets';
import { logEngine } from '../../../logging/log-engine';
import { cappedConcurrency } from './core-share';
import { totalCores } from './queue-settings';
import type { RenderPhase, RenderQueueJob, RenderStartRequest } from '../../../shared/ipc/types';
import { renderQueuedStill } from './run-still';
import { STUDIO_EXPORT_CONTEXT_MISSING } from '../../../shared/studio/export-entry-error';
import { confinedBundleId, confinedOutcome } from '../confined-bundle';
import { isDoorSourceEntry } from '../door-source-confine';

/** Tone.js sound is made by running the TSX in an app window that can read the disk, so never for door source (T127). */
export const DOOR_TONE_REFUSED = 'Tone.js sound is not available for TSX sent through outside access. Use an audio file in the TSX instead, or leave the sound out.';

/** What a job hands the engine: the render request, plus a still's kind and frame (T15). */
type JobRequest = RenderStartRequest & Pick<RenderQueueJob, 'kind' | 'stillFrame'>;

const log = logEngine.createLogger('RenderJob');

export interface RenderJobSink {
  progress(percent: number, phase: RenderPhase, message?: string, framesRendered?: number, totalFrames?: number): void;
  encoderResolved(encoderName: string, hardwareAccelerated: boolean): void;
  thumbnailReady(tsxFilePath: string, thumbnailPath: string): void;
}

export interface RenderJobOutcome {
  success: boolean;
  outputPath?: string;
  fileSize?: number;
  error?: string;
  message?: string;
  reportPath?: string;
}

interface Bundled {
  bundleUrl: string;
  compositions?: Array<{ id: string; width: number; height: number; fps: number; durationInFrames: number }>;
  captionFrames?: number;
  cleanup?: () => Promise<void>;
}

/** The server a bundle URL is served from, or null for anything that is not a URL. */
function originOf(url: string | undefined): string | null {
  try {
    return url ? new URL(url).origin : null;
  } catch {
    return null;
  }
}

const tick = (sink: RenderJobSink) => (phase: RenderPhase, message: string) => (percent: number) =>
  sink.progress(clampPercent(percent), phase, message);

async function bundleCaption(data: RenderStartRequest, sink: RenderJobSink): Promise<Bundled | string> {
  const inputProps = data.inputProps as
    | { segments?: Array<{ start: number; end: number; text: string }>; videoPath?: string }
    | undefined;
  let durationInFrames = 300;
  const segments = inputProps?.segments;
  if (segments && segments.length > 0) durationInFrames = Math.ceil((segments[segments.length - 1].end + 1) * data.fps);

  const { entryPath, cleanup } = await createCaptionEntry({
    styleId: extractStyleIdFromCompositionId(data.compositionId),
    mode: isBurnInComposition(data.compositionId) ? 'burnin' : 'overlay',
    compositionId: data.compositionId,
    width: data.width,
    height: data.height,
    fps: data.fps,
    durationInFrames,
    videoPath: inputProps?.videoPath,
    bundlerPort: getBundlerPort() ?? 3100,
    segments,
  });
  const message = 'Bundling caption composition...';
  sink.progress(0, 'bundling', message);
  const result = await bundleComposition(entryPath, { skipWrapper: true, onProgress: tick(sink)('bundling', message) });
  await cleanup();
  if (!result.success || !result.serveUrl) return result.error || 'Caption bundling failed';
  return { bundleUrl: result.serveUrl, compositions: result.compositions, captionFrames: durationInFrames };
}

async function extractTone(data: RenderStartRequest, sink: RenderJobSink): Promise<{ wav?: string; cleanup?: () => Promise<void> }> {
  try {
    const tsx = await fs.readFile(data.filePath, 'utf-8');
    if (!detectToneImport(tsx)) return {};
    log.info('Detected Tone.js import, extracting audio', { filePath: data.filePath });
    sink.progress(0, 'extracting_audio', 'Extracting audio...');
    const extraction = await extractToneAudio({
      filePath: data.filePath,
      durationSeconds: 10,
      fps: data.fps || 30,
      width: data.width,
      height: data.height,
      onProgress: tick(sink)('extracting_audio', 'Extracting audio...'),
    });
    if (extraction.success && extraction.wavPath) return { wav: extraction.wavPath, cleanup: extraction.cleanup };
    log.warn('Tone.js audio extraction failed, rendering without audio', { error: extraction.error });
  } catch (err) {
    log.warn('Tone.js detection failed, rendering normally', { error: err instanceof Error ? err.message : String(err) });
  }
  return {};
}

async function bundleTsx(data: RenderStartRequest, sink: RenderJobSink): Promise<Bundled | string> {
  if (!data.filePath) return 'Missing required field: filePath or bundleUrl';
  const door = isDoorSourceEntry(data.filePath);
  if (door && detectToneImport(await fs.readFile(data.filePath, 'utf-8'))) return DOOR_TONE_REFUSED;
  const tone = door ? {} : await extractTone(data, sink);
  const message = 'Bundling composition...';
  sink.progress(0, 'bundling', message);
  const result = await bundleComposition(data.filePath, {
    toneAudioPath: tone.wav,
    onProgress: tick(sink)('bundling', message),
    ...(data.exportEngine ? { isStudioExport: true } : {}),
  });
  if (!result.success || !result.serveUrl) {
    if (tone.cleanup) tone.cleanup().catch(() => {});
    return result.error || 'Bundling failed';
  }
  return { bundleUrl: result.serveUrl, compositions: result.compositions, cleanup: tone.cleanup };
}

async function bundle(data: RenderStartRequest, sink: RenderJobSink): Promise<Bundled | string> {
  if (data.bundleUrl) return { bundleUrl: data.bundleUrl };
  return isCaptionComposition(data.compositionId) ? bundleCaption(data, sink) : bundleTsx(data, sink);
}

/**
 * Run one job. `isCancelled` is read between stages, so a job cancelled while
 * it bundles never starts its render.
 */
export async function runRenderJob(
  jobId: string,
  data: JobRequest,
  sink: RenderJobSink,
  isCancelled: () => boolean,
  /** The most cores this render may use (T14); none = its own setting. */
  coreShare?: number,
): Promise<RenderJobOutcome> {
  sink.progress(0, 'preparing', 'Preparing...');
  let bundled: Bundled | string;
  try {
    bundled = await bundle(data, sink);
  } catch (err) {
    return { success: false, error: err instanceof Error ? err.message : String(err) };
  }
  if (typeof bundled === 'string') return { success: false, error: bundled };
  const cleanup = () => {
    if (bundled !== null && typeof bundled !== 'string' && bundled.cleanup) bundled.cleanup().catch(() => {});
  };
  if (isCancelled()) {
    cleanup();
    return { success: false, error: 'Cancelled' };
  }
  let outcome: RenderJobOutcome;
  try {
    outcome = await renderBundled(jobId, data, bundled, sink, coreShare);
  } catch (err) {
    outcome = { success: false, error: err instanceof Error ? err.message : String(err) };
  } finally {
    cleanup();
  }
  // Door source that reached outside its own files fails, whatever the render did (T127).
  const confined = confinedBundleId(bundled.bundleUrl);
  return confined ? confinedOutcome(confined, outcome) : outcome;
}

async function renderBundled(jobId: string, data: JobRequest, bundled: Bundled, sink: RenderJobSink, coreShare?: number): Promise<RenderJobOutcome> {
  // Composition metadata from the bundle skips selectComposition's Chromium launch.
  const matched = bundled.compositions?.find((c) => c.id === data.compositionId);
  const width = matched && !bundled.captionFrames ? matched.width : data.width || 1920;
  const height = matched && !bundled.captionFrames ? matched.height : data.height || 1080;
  const fps = matched && !bundled.captionFrames ? matched.fps : data.fps || 30;
  const durationInFrames = bundled.captionFrames ?? matched?.durationInFrames;

  sink.progress(0, 'rendering', 'Starting render...');
  const timeoutInMilliseconds = (await getRenderTimeoutSeconds()) * 1000;
  // Per-render override wins over the persisted Settings default.
  const gpuBackend = data.gpuBackend ?? (await getRenderDefaultGpuBackend());
  const hardwareAcceleration = data.hardwareAcceleration ?? (await getRenderDefaultHardwareAcceleration());

  if (data.exportEngine) {
    const context = await readExportContext(data.filePath);
    if (!context) return { success: false, error: STUDIO_EXPORT_CONTEXT_MISSING };
    // A Studio export never opens the render dialog, so the Settings default CPU usage applies.
    const own = data.cpuUsage !== undefined ? data.cpuUsage : renderCpuUsageConcurrency(await getRenderDefaultCpuUsage());
    const cpuUsage = cappedConcurrency(own, coreShare, totalCores());
    const result = await runStudioExport({
      jobId,
      engineId: data.exportEngine,
      verifyAgainstEngine: data.verifyAgainstEngine,
      project: context.project,
      entry: context.entry,
      bundleUrl: bundled.bundleUrl,
      outputPath: data.outputPath,
      render: { crf: data.crf, scale: data.scale, cpuUsage, gpuBackend, hardwareAcceleration, timeoutInMilliseconds },
      onProgress: (phase, percent, frames, message) => sink.progress(clampPercent(percent), phase, message, frames?.done, frames?.total),
      onEncoderResolved: (info) => sink.encoderResolved(info.encoderName, info.hardwareAccelerated),
    });
    return { success: true, outputPath: result.outputPath, fileSize: result.fileSize, message: result.message, reportPath: result.reportPath };
  }

  // A TSX builder version's files: computed per render, so a queued job never
  // carries a URL on a port from an earlier run.
  const inputProps = data.filePath
    ? await withVersionAssets(data.filePath, originOf(bundled.bundleUrl), data.inputProps)
    : data.inputProps;

  if (data.kind === 'still') {
    return renderQueuedStill(
      { jobId, serveUrl: bundled.bundleUrl, compositionId: data.compositionId, outputPath: data.outputPath, frame: data.stillFrame ?? 0, inputProps, gpuBackend, timeoutInMilliseconds },
      sink,
    );
  }

  const outcome = await new Promise<RenderJobOutcome>((resolve, reject) => {
    renderComposition(
      {
        bundleUrl: bundled.bundleUrl,
        compositionId: data.compositionId,
        outputPath: data.outputPath,
        codec: data.codec || 'h264',
        width,
        height,
        fps,
        crf: data.crf,
        muted: data.muted,
        scale: data.scale,
        everyNthFrame: data.everyNthFrame,
        numberOfGifLoops: data.numberOfGifLoops,
        inputProps,
        durationInFrames,
        transparent: data.transparent,
        cpuUsage: cappedConcurrency(data.cpuUsage, coreShare, totalCores()),
        gpuBackend,
        hardwareAcceleration,
        timeoutInMilliseconds,
      },
      (p) => sink.progress(clampPercent(p.percent), 'rendering', undefined, p.framesRendered, p.totalFrames),
      (done) => resolve({ success: done.success, outputPath: done.outputPath, fileSize: done.fileSize, error: done.error }),
      jobId,
      (info) => sink.encoderResolved(info.encoderName, info.hardwareAccelerated),
    ).catch(reject);
  });

  if (outcome.success && outcome.outputPath && data.filePath) {
    const output = outcome.outputPath;
    void (async () => {
      const thumb = await generateThumbnail(output, data.filePath);
      if (thumb) sink.thumbnailReady(data.filePath, thumb);
    })().catch(() => {});
  }
  return outcome;
}
