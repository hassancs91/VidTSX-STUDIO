// The in-order render (P2 part 3, purity_check): a prepared build's frames
// 0..N in ONE page, the way the preview plays them, kept only where asked.
// Moved out of build-stills.ts (P4 part 2) to keep that file in size.
// Since release 1.6 (T23) it is a LIGHT job in the app's one render queue.

import fs from 'fs/promises';
import { makeCancelSignal, renderFrames } from '@remotion/renderer';
import { getRemotionBinariesDir } from '../../utils/paths';
import { clampFrames, framePath, STILL_TIMEOUT_MS, type PreparedBuild } from './build-stills';
import { eitherSignal, runQueued } from '../render-queue/queue-door';
import { renderSourceOr } from '../render-queue/render-source';

type InOrderOptions = { label: string; scale?: number; signal?: AbortSignal };
type InOrderResult = { frames: Array<{ frame: number; path: string }>; rendered: number };

/**
 * Render frames 0..max(keep) IN ORDER in ONE page (renderFrames, concurrency 1:
 * the way the preview plays them) and save only `keep` as PNGs at `scale`.
 */
export function renderPreparedInOrder(prepared: PreparedBuild, outDir: string, keep: number[], options: InOrderOptions): Promise<InOrderResult> {
  const { width, height, fps, id } = prepared.composition;
  return runQueued(
    { kind: 'probe', label: `Builder check: ${options.label}`, compositionId: id, outputPath: outDir, width, height, fps },
    (slot) => renderInOrderNow(prepared, outDir, keep, { ...options, signal: eitherSignal(options.signal, slot.signal) }),
    { source: renderSourceOr({ source: 'tsx-creator' }), ...(options.signal ? { signal: options.signal } : {}) },
  );
}

async function renderInOrderNow(prepared: PreparedBuild, outDir: string, keep: number[], options: InOrderOptions): Promise<InOrderResult> {
  const { signal } = options;
  const wanted = clampFrames(keep, prepared.composition.durationInFrames);
  const last = wanted[wanted.length - 1] ?? 0;
  const buffers = new Map<number, Buffer>();
  const { cancel, cancelSignal } = makeCancelSignal();
  signal?.addEventListener('abort', cancel, { once: true });
  let rendered = 0;
  try {
    signal?.throwIfAborted();
    await renderFrames({
      composition: prepared.composition,
      serveUrl: prepared.serveUrl,
      inputProps: prepared.inputProps,
      outputDir: null,
      frameRange: [0, last],
      concurrency: 1,
      imageFormat: 'png',
      ...(options.scale ? { scale: options.scale } : {}),
      onStart: () => {},
      onFrameUpdate: (count) => {
        rendered = count;
      },
      onFrameBuffer: (buffer, frame) => {
        if (wanted.includes(frame)) buffers.set(frame, buffer);
      },
      chromiumOptions: { disableWebSecurity: true, gl: prepared.gl },
      timeoutInMilliseconds: STILL_TIMEOUT_MS,
      binariesDirectory: getRemotionBinariesDir() ?? undefined,
      cancelSignal,
    });
  } finally {
    signal?.removeEventListener('abort', cancel);
  }
  const frames: Array<{ frame: number; path: string }> = [];
  for (const frame of wanted) {
    const buffer = buffers.get(frame);
    if (!buffer) throw new Error(`The in-order render did not return frame ${frame}.`);
    const output = framePath(outDir, options.label, frame, 'png');
    await fs.writeFile(output, buffer);
    frames.push({ frame, path: output });
  }
  return { frames, rendered };
}
