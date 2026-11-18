/**
 * The final mux failed after the frames were rendered (X2). The scratch folder
 * leaves with the export, and whatever a crash leaves in it is swept at the
 * next start, so the rendered video is taken out first: next to the file the
 * export was to write, where the user looks for it.
 *
 * A media file is moved. An engine's concat LIST is not the video (it names
 * pieces inside the scratch), so its pieces are joined by one stream copy:
 * no re-encode, the cost of reading the pieces once.
 */
import fs from 'fs/promises';
import path from 'path';
import { logEngine } from '../../../../logging/log-engine';
import { getFfmpegBinary, runFfmpeg } from '../ffmpeg-bin';
import { lastFailureLine } from './failure-reason';
import { videoInputArgs } from './finishing';
import type { ExportEngineProduct } from './types';

const log = logEngine.createLogger('StudioExportKeep');

export interface KeptRenderedVideo {
  path: string;
  /** False when the sound was in another file of the scratch: only the picture is kept. */
  hasSound: boolean;
}

export interface KeepRenderedVideoOptions {
  jobId: string;
  product: Pick<ExportEngineProduct, 'videoPath' | 'videoDemuxer' | 'audioPath'>;
  /** The file the export was to write; the kept video is `<its name>.rendered-video.<ext>` beside it. */
  outputPath: string;
  signal: AbortSignal;
}

/** Null when the video could not be kept: the caller then reports the mux failure alone. */
export async function keepRenderedVideo(options: KeepRenderedVideoOptions): Promise<KeptRenderedVideo | null> {
  const { product, outputPath } = options;
  const pieces = product.videoDemuxer === 'concat';
  const { dir, name } = path.parse(outputPath);
  const ext = pieces ? '.mkv' : path.extname(product.videoPath) || '.mkv';
  const keptPath = path.join(dir, `${name}.rendered-video${ext}`);
  try {
    if (pieces) {
      const ffmpeg = await getFfmpegBinary('ffmpeg');
      await runFfmpeg(
        ffmpeg,
        ['-y', '-hide_banner', '-nostdin', ...videoInputArgs(product.videoPath, 'concat'), '-map', '0:v:0', '-c:v', 'copy', '-an', keptPath],
        { signal: options.signal },
      );
    } else {
      await moveFile(product.videoPath, keptPath);
    }
    await fs.access(keptPath);
    log.info('The export failed after its render: the rendered video was kept', { jobId: options.jobId, keptPath, joined: pieces });
    return { path: keptPath, hasSound: !pieces && product.audioPath === product.videoPath };
  } catch (err) {
    await fs.rm(keptPath, { force: true }).catch(() => {});
    log.warn('The export failed after its render and the rendered video could not be kept', { jobId: options.jobId, keptPath, error: err instanceof Error ? err.message : String(err) });
    return null;
  }
}

/**
 * The error to throw for a step that failed AFTER the render (the audio pass, the mux). It leads
 * with where the rendered video was kept, then gives the reason in one line (X162: ffmpeg's whole
 * stderr sat in front of the one sentence the user needs). The whole failure text goes to the
 * log, and the failure itself is the error's `cause`. The failure itself, unchanged, when the
 * export was cancelled or the video could not be kept. `onKeeping` runs right before the keep starts.
 */
export async function failureWithKeptVideo(failure: unknown, options: KeepRenderedVideoOptions, onKeeping?: () => void): Promise<unknown> {
  if (options.signal.aborted) return failure;
  onKeeping?.();
  const kept = await keepRenderedVideo(options);
  if (!kept || options.signal.aborted) return failure;
  const failureText = failure instanceof Error ? failure.message : String(failure);
  log.warn('The step that failed after the render, in full', { jobId: options.jobId, error: failureText });
  const reason = lastFailureLine(failureText);
  const keptNote = kept.hasSound ? 'The rendered video was kept' : 'The rendered video was kept, without its sound';
  const stopped = reason ? `The export stopped at its last step: ${reason}` : 'The export stopped at its last step.';
  return new Error(`${keptNote}: ${kept.path}\n\n${stopped}`, { cause: failure });
}

/** A rename; a copy when the scratch and the output folder are on different drives. */
async function moveFile(from: string, to: string): Promise<void> {
  try {
    await fs.rename(from, to);
  } catch {
    await fs.copyFile(from, to);
  }
}
