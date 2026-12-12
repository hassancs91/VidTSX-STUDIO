// The timeline as the viewer sees it, for the assistant's look (view_frames):
// stills of chosen moments through the EXPORT path (createExportEntry, the
// same bundle, renderStill), so shots, captions, filters and stacked clips are
// drawn. Video is read from ready proxies. The bundle is cached by the entry's
// content: a second look at an unchanged project pays only for its frames.

import fs from 'fs/promises';
import path from 'path';
import crypto from 'crypto';
import { makeCancelSignal, renderStill, selectComposition } from '@remotion/renderer';
import { logEngine } from '../../../logging/log-engine';
import type { StudioProject } from '../../../shared/types/studio';
import { ensureTempDir, getRemotionBinariesDir, getTempDir } from '../../utils/paths';
import { probeGlBackend } from '../gl-backend-probe';
import { runQueued } from '../render-queue/queue-door';
import { renderSourceOr } from '../render-queue/render-source';
import { bundleComposition, ensureAssetServerUrl } from '../remotion-bundler';
import { createExportEntry } from './export-entry';
import { FRAME_VIEW_SIDE } from './frame-views';

const log = logEngine.createLogger('StudioCompositeViews');
const STILL_TIMEOUT_MS = 120_000;

/** The frame number of a moment, kept inside the composition. */
export function compositeFrameAt(seconds: number, fps: number, durationInFrames: number): number {
  return Math.min(Math.max(0, durationInFrames - 1), Math.max(0, Math.round(seconds * fps)));
}

/** The factor that brings the picture's longest side down to the look's size. */
export function compositeScale(width: number, height: number): number {
  const longest = Math.max(width, height);
  return longest > FRAME_VIEW_SIDE ? FRAME_VIEW_SIDE / longest : 1;
}

/**
 * One small JPEG per moment (timeline seconds), in the order given. Throws
 * when the project cannot be prepared, bundled or rendered; the caller falls
 * back to the footage alone.
 */
export async function renderCompositeViews(project: StudioProject, seconds: readonly number[], signal?: AbortSignal): Promise<Buffer[]> {
  const started = Date.now();
  const entry = await createExportEntry(project, await ensureAssetServerUrl(), undefined, 'proxy');
  signal?.throwIfAborted();
  const bundle = await bundleComposition(entry.entryPath, signal ? { signal } : undefined);
  if (!bundle.success || !bundle.serveUrl) throw new Error(`Bundling the timeline failed: ${bundle.error ?? 'unknown error'}`);
  const serveUrl = bundle.serveUrl;
  signal?.throwIfAborted();

  const gl = (await probeGlBackend()).gl;
  const binariesDirectory = getRemotionBinariesDir() ?? undefined;
  const chromiumOptions = { disableWebSecurity: true, gl };
  const composition = await selectComposition({
    serveUrl,
    id: entry.compositionId,
    inputProps: {},
    chromiumOptions,
    timeoutInMilliseconds: STILL_TIMEOUT_MS,
    binariesDirectory,
  });
  const scale = compositeScale(entry.width, entry.height);
  await ensureTempDir();
  const stem = path.join(getTempDir(), `composite-view-${crypto.randomUUID()}`);

  const pictures = await runQueued(
    { kind: 'still', label: `Assistant look: ${project.name}`, compositionId: entry.compositionId, outputPath: getTempDir(), width: entry.width, height: entry.height },
    async (slot) => {
      const { cancel, cancelSignal } = makeCancelSignal();
      slot.signal.addEventListener('abort', cancel, { once: true });
      signal?.addEventListener('abort', cancel, { once: true });
      const done: Buffer[] = [];
      for (const [i, at] of seconds.entries()) {
        signal?.throwIfAborted();
        const output = `${stem}-${i}.jpg`;
        try {
          await renderStill({
            composition,
            serveUrl,
            output,
            frame: compositeFrameAt(at, entry.fps, entry.durationInFrames),
            imageFormat: 'jpeg',
            jpegQuality: 80,
            scale,
            inputProps: {},
            chromiumOptions,
            timeoutInMilliseconds: STILL_TIMEOUT_MS,
            binariesDirectory,
            cancelSignal,
          });
          done.push(await fs.readFile(output));
        } finally {
          await fs.rm(output, { force: true });
        }
      }
      return done;
    },
    { source: renderSourceOr({ source: 'studio' }), ...(signal ? { signal } : {}) },
  );
  log.info('Rendered timeline pictures for the assistant', {
    projectId: project.id,
    frames: seconds.length,
    bundleCached: bundle.cached === true,
    ms: Date.now() - started,
  });
  return pictures;
}
