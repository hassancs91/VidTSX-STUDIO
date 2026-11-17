/**
 * One Studio export, end to end: engine → audio pass → finishing stage
 * (→ verification in dev). Owns the scratch folder and the cancel signal;
 * the render handler owns the IPC events and the queue record.
 */
import fs from 'fs/promises';
import path from 'path';
import { app } from 'electron';
import { logEngine } from '../../../../logging/log-engine';
import { getTempDir } from '../../../utils/paths';
import type { ExportEngineId } from '../../../../shared/studio/export-engines';
import type { RenderPhase } from '../../../../shared/ipc/types';
import type { StudioProject } from '../../../../shared/types/studio';
import type { StudioExportEntry } from '../export-entry';
import { registerShotAssetRoots } from '../shot-version-files';
import { withRemotionTempDir } from './remotion-temp-scope';
import { removeDirWithRetry } from './remove-dir-retry';
import { renderTimelineAudio } from './audio-pass';
import { checkExportDisk } from './export-disk-check';
import { checkExportFonts } from './export-font-check';
import { finishExport } from './finishing';
import { keepRenderedVideo } from './keep-rendered-video';
import { resolveExportEngine } from './registry';
import { EXPORT_COLOR, type ExportRenderSettings } from './types';
import { summaryLine, verifyExport } from './verify';

const log = logEngine.createLogger('StudioExportRun');

export interface StudioExportRunOptions {
  jobId: string;
  engineId: ExportEngineId;
  verifyAgainstEngine?: ExportEngineId;
  project: StudioProject;
  entry: StudioExportEntry;
  bundleUrl: string;
  outputPath: string;
  render: ExportRenderSettings;
  onProgress: (phase: RenderPhase, percent: number, frames?: { done: number; total: number }, message?: string) => void;
  onEncoderResolved?: (info: { encoderName: string; hardwareAccelerated: boolean }) => void;
}

export interface StudioExportResult {
  outputPath: string;
  fileSize: number;
  message?: string;
  reportPath?: string;
}

const active = new Map<string, AbortController>();

export function cancelStudioExport(jobId: string): boolean {
  const controller = active.get(jobId);
  if (!controller) return false;
  controller.abort();
  return true;
}

export function isStudioExportActive(jobId: string): boolean {
  return active.has(jobId);
}

/** Verification is a development instrument (D5), never a shipped option. */
export function isExportVerifyAvailable(): boolean {
  return !app.isPackaged || process.env.VIDTSX_EXPORT_VERIFY === '1';
}

export async function runStudioExport(options: StudioExportRunOptions): Promise<StudioExportResult> {
  const controller = new AbortController();
  active.set(options.jobId, controller);
  const { signal } = controller;

  // Disk preflight (T7): before anything is created, so a refusal touches nothing.
  const disk = await checkExportDisk(options);
  const refusal = disk.verdict && !disk.verdict.ok ? disk.verdict : null;
  if (signal.aborted || refusal) {
    active.delete(options.jobId);
    if (!refusal) throw new Error('Cancelled');
    log.warn('Export refused: not enough disk space', { jobId: options.jobId, drives: refusal.drives });
    throw new Error(refusal.message);
  }

  // Font preflight (T7): every Google Font the shot copies use is cached BEFORE the first
  // frame, so the render never reaches Google Fonts (the proxy's mid-render 502 path).
  const fontUrls = options.entry.fontUrls ?? [];
  if (fontUrls.length > 0) options.onProgress('preparing', 0, undefined, 'Checking fonts…');
  const fonts = await checkExportFonts(options.jobId, fontUrls);
  if (signal.aborted || !fonts.ok) {
    active.delete(options.jobId);
    if (fonts.ok) throw new Error('Cancelled');
    log.warn('Export refused: fonts not cached and upstream unreachable', { jobId: options.jobId, failed: fonts.failed.length, families: fonts.families });
    throw new Error(fonts.message);
  }

  // The output folder (E1): a fresh profile has no Videos\VidTSX, and the mux at the very
  // end can't create it. Made here, after the refusals and before the first frame, so a
  // folder that can't be made fails now instead of after the whole render.
  const outputDir = path.dirname(options.outputPath);
  try {
    await fs.mkdir(outputDir, { recursive: true });
  } catch (err) {
    active.delete(options.jobId);
    log.warn('Export refused: output folder could not be created', { jobId: options.jobId, outputDir, error: err instanceof Error ? err.message : String(err) });
    throw new Error(`Could not create the export folder ${outputDir}. Pick another output folder and export again.`);
  }

  const workDir = path.join(getTempDir(), 'export', options.jobId);
  // Remotion's own temporary folders for this job (its copy of every source, the browser
  // profile) are made here, so they leave with the scratch on success, cancel and failure.
  const remotionTemp = path.join(workDir, 'remotion');
  await fs.mkdir(remotionTemp, { recursive: true });

  try {
    return await withRemotionTempDir(remotionTemp, () => produceExport(options, workDir, signal));
  } finally {
    active.delete(options.jobId);
    await removeScratch(workDir, options.jobId);
    if (signal.aborted) await fs.rm(options.outputPath, { force: true }).catch(() => {});
  }
}

async function produceExport(options: StudioExportRunOptions, workDir: string, signal: AbortSignal): Promise<StudioExportResult> {
  const startedAt = Date.now();
  const engine = resolveExportEngine(options.engineId);
  const { entry } = options;
  // A builder shot's files (vN.assets/) are served from roots this process may not know yet: an
  // export queued before a restart. Every engine, the audio pass and the dev verify render after this.
  registerShotAssetRoots(entry.assetRoots);

  // 1. Frames — the engine's job.
  options.onProgress('rendering', 0, { done: 0, total: entry.durationInFrames });
  const product = await engine.produce({
    jobId: options.jobId,
    project: options.project,
    entry,
    bundleUrl: options.bundleUrl,
    workDir,
    render: options.render,
    color: EXPORT_COLOR,
    signal,
    onProgress: (p) => {
      const percent = p.totalFrames > 0 ? Math.round((p.framesDone / p.totalFrames) * 100) : 0;
      options.onProgress('rendering', percent, { done: p.framesDone, total: p.totalFrames }, p.message);
    },
    onEncoderResolved: options.onEncoderResolved,
  });
  const framesDoneAt = Date.now();

  // 2. The one audio pass over the whole timeline (D6/D7) — the engine's
  // own when it made one in the same pass, else rendered here. The frame
  // counts stay on every later tick: the queue row persists the last one.
  const allFrames = { done: entry.durationInFrames, total: entry.durationInFrames };
  options.onProgress('finishing', 0, allFrames, 'Mixing audio…');
  let audioPath = product.audioPath;
  if (!audioPath) {
    audioPath = path.join(workDir, 'audio.wav');
    await renderTimelineAudio({
      bundleUrl: options.bundleUrl,
      entry,
      outputPath: audioPath,
      render: options.render,
      signal,
      onProgress: (fraction) => options.onProgress('finishing', Math.round(fraction * 80), allFrames, 'Mixing audio…'),
    });
  }
  const audioDoneAt = Date.now();

  // 3. Mux under the colour policy.
  options.onProgress('finishing', 80, allFrames, 'Writing the file…');
  try {
    await finishExport({
      videoPath: product.videoPath,
      videoDemuxer: product.videoDemuxer,
      expectedFrames: product.frames,
      audioPath,
      outputPath: options.outputPath,
      color: EXPORT_COLOR,
      fps: entry.fps,
      signal,
      onProgress: (fraction) => options.onProgress('finishing', 80 + Math.round(fraction * 20), allFrames, 'Writing the file…'),
    });
  } catch (err) {
    // X2: the frames are rendered and only this last write failed. The video leaves the
    // scratch before the scratch is removed, and the error says where it is.
    if (signal.aborted) throw err;
    options.onProgress('finishing', 99, allFrames, 'Keeping the rendered video…');
    const kept = await keepRenderedVideo({ jobId: options.jobId, product, outputPath: options.outputPath, signal });
    if (!kept || signal.aborted) throw err;
    const reason = (err instanceof Error ? err.message : String(err)).trim();
    const keptNote = kept.hasSound ? 'The rendered video was kept' : 'The rendered video was kept, without its sound';
    throw new Error(`${reason}${/[.!?…]$/.test(reason) ? '' : '.'} ${keptNote}: ${kept.path}`, { cause: err });
  }
  log.info('Export finished', {
    jobId: options.jobId,
    engine: options.engineId,
    frames: entry.durationInFrames,
    framesMs: framesDoneAt - startedAt,
    audioPassMs: audioDoneAt - framesDoneAt,
    muxMs: Date.now() - audioDoneAt,
  });

  // 4. Dev verification (D5).
  let message = product.notes?.join(' ');
  let reportPath: string | undefined;
  if (options.verifyAgainstEngine && isExportVerifyAvailable()) {
    options.onProgress('verifying', 0, allFrames, 'Rendering the reference export…');
    const verified = await verifyExport({
      jobId: options.jobId,
      project: options.project,
      entry,
      bundleUrl: options.bundleUrl,
      workDir,
      render: options.render,
      color: EXPORT_COLOR,
      signal,
      candidate: { engineId: options.engineId, outputPath: options.outputPath },
      referenceEngineId: options.verifyAgainstEngine,
      audioPath,
      onProgress: (fraction, note) => options.onProgress('verifying', Math.round(fraction * 100), allFrames, note),
    });
    reportPath = verified.reportPath;
    message = [message, summaryLine(verified.report)].filter(Boolean).join(' ');
    log.info('Export verified', { jobId: options.jobId, reportPath, summary: verified.report.summary });
  }

  const stat = await fs.stat(options.outputPath);
  return { outputPath: options.outputPath, fileSize: stat.size, message, reportPath };
}

/**
 * Remove an export's scratch folder (the TS pieces, the joined video, the
 * WAV, a browser span's intermediate, Remotion's copies of the sources).
 */
async function removeScratch(dir: string, jobId: string): Promise<void> {
  await removeDirWithRetry(dir, 'Export scratch folder', { jobId });
}

/**
 * Startup sweep: scratch folders and Remotion's per-render asset copies
 * (`%TEMP%\remotion-v4…-assets…`, T5's leak) that a crash or a kill left
 * behind — no export of ours is running when the app starts, and a Remotion
 * asset folder untouched for an hour belongs to no live render.
 */
export async function sweepExportScratch(): Promise<{ scratch: number; remotionAssets: number }> {
  const result = { scratch: 0, remotionAssets: 0 };
  const root = path.join(getTempDir(), 'export');
  for (const name of await fs.readdir(root).catch(() => [] as string[])) {
    await fs.rm(path.join(root, name), { recursive: true, force: true }).then(() => { result.scratch++; }, () => {});
  }
  const staleBefore = Date.now() - 60 * 60 * 1000;
  for (const dir of await remotionAssetDirs()) {
    const stat = await fs.stat(dir).catch(() => null);
    if (!stat?.isDirectory() || stat.mtimeMs > staleBefore) continue;
    await fs.rm(dir, { recursive: true, force: true }).then(() => { result.remotionAssets++; }, () => {});
  }
  if (result.scratch > 0 || result.remotionAssets > 0) log.info('Swept export leftovers', result);
  return result;
}

async function remotionAssetDirs(): Promise<string[]> {
  const tmp = app.getPath('temp');
  const names = await fs.readdir(tmp).catch(() => [] as string[]);
  return names.filter((name) => /^remotion-v\d+\.\d+\.\d+-assets/.test(name)).map((name) => path.join(tmp, name));
}
