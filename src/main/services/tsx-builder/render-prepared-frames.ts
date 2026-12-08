// The builder's stills (P2; moved out of build-stills.ts in release 1.6, T23):
// each frame of a prepared build is its own renderStill. Since T23 a batch is
// a LIGHT job in the app's one render queue, so builder stills show on the
// Queue screen, run beside a heavy render and can be cancelled there.

import { makeCancelSignal, renderStill } from '@remotion/renderer';
import { getRemotionBinariesDir } from '../../utils/paths';
import { readFrameTextLog, type FrameTextGroup } from './frame-text';
import { clampFrames, framePath, STILL_TIMEOUT_MS, type PreparedBuild } from './build-stills';
import { eitherSignal, runQueued } from '../render-queue/queue-door';
import { renderSourceOr } from '../render-queue/render-source';

type FramesOptions = { label: string; imageFormat?: 'jpeg' | 'png'; scale?: number; reverse?: boolean; frameText?: boolean; signal?: AbortSignal };

/** A rendered frame; `text` = what its page's frame-text probe last logged (asked with `frameText`). */
export interface PreparedFrame {
  frame: number;
  path: string;
  text?: FrameTextGroup[] | null;
}

/**
 * Render `frames` (clamped, in order) of a prepared build to `<outDir>/<label>-fNNN.<ext>`,
 * full size unless `scale`. Each frame is its own renderStill: a fresh page that renders only it.
 * `reverse` renders the last frame first (the purity check's "alone" pass).
 */
async function renderPreparedFramesNow(
  prepared: PreparedBuild,
  outDir: string,
  frames: number[],
  options: { label: string; imageFormat?: 'jpeg' | 'png'; scale?: number; reverse?: boolean; frameText?: boolean; signal?: AbortSignal },
): Promise<PreparedFrame[]> {
  const { signal } = options;
  const imageFormat = options.imageFormat ?? 'jpeg';
  const binariesDirectory = getRemotionBinariesDir() ?? undefined;
  const { cancel, cancelSignal } = makeCancelSignal();
  signal?.addEventListener('abort', cancel, { once: true });
  const out: PreparedFrame[] = [];
  const ordered = clampFrames(frames, prepared.composition.durationInFrames);
  if (options.reverse) ordered.reverse();
  try {
    for (const frame of ordered) {
      signal?.throwIfAborted();
      const output = framePath(outDir, options.label, frame, imageFormat === 'png' ? 'png' : 'jpg');
      // The page's last report wins: it logs after every DOM change and closes after its screenshot.
      const seen: { groups: FrameTextGroup[] | null } = { groups: null };
      const onBrowserLog = (log: { text: string }) => {
        const groups = readFrameTextLog(log.text);
        if (groups) seen.groups = groups;
      };
      await renderStill({
        composition: prepared.composition,
        serveUrl: prepared.serveUrl,
        output,
        frame,
        imageFormat,
        ...(imageFormat === 'jpeg' ? { jpegQuality: 90 } : {}),
        ...(options.scale ? { scale: options.scale } : {}),
        inputProps: prepared.inputProps,
        chromiumOptions: { disableWebSecurity: true, gl: prepared.gl },
        timeoutInMilliseconds: STILL_TIMEOUT_MS,
        binariesDirectory,
        cancelSignal,
        ...(options.frameText ? { onBrowserLog } : {}),
      });
      out.push({ frame, path: output, ...(options.frameText ? { text: seen.groups } : {}) });
    }
  } finally {
    signal?.removeEventListener('abort', cancel);
  }
  return out;
}

/** Render a batch of stills as one light queue job (the builder's own label). */
export function renderPreparedFrames(prepared: PreparedBuild, outDir: string, frames: number[], options: FramesOptions): Promise<PreparedFrame[]> {
  const { width, height, fps, id } = prepared.composition;
  return runQueued(
    { kind: 'still', label: `Builder stills: ${options.label}`, compositionId: id, outputPath: outDir, width, height, fps },
    (slot) => renderPreparedFramesNow(prepared, outDir, frames, { ...options, signal: eitherSignal(options.signal, slot.signal) }),
    { source: renderSourceOr({ source: 'tsx-creator' }), ...(options.signal ? { signal: options.signal } : {}) },
  );
}
