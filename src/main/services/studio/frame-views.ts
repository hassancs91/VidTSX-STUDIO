// Frames for the assistant to LOOK at: which moments to sample, which file
// plays under a moment of the timeline, and the ffmpeg grab of one small JPEG
// (media/video-edit's single-frame seek, scaled down so a strip of frames
// stays cheap to read). The times and the timeline lookup are pure.

import fs from 'fs/promises';
import path from 'path';
import crypto from 'crypto';
import type { StudioMediaAsset, StudioShot, StudioTimeline } from '../../../shared/types/studio';
import { ensureTempDir, getTempDir } from '../../utils/paths';
import { runFfmpeg, toFfmpegPath } from '../media/ffmpeg-run';

export const FRAME_VIEW_MAX = 12;
/** Longest side of a frame the assistant is shown, in pixels. */
export const FRAME_VIEW_SIDE = 768;
const PICTURE_KINDS = new Set(['video', 'image']);

const round = (seconds: number) => Math.round(seconds * 1000) / 1000;

/** One moment, or `count` moments spread evenly from `from` to `to`, both ends included. */
export function frameViewTimes(input: { at?: number; from?: number; to?: number; count?: number }): number[] | string {
  if (input.at !== undefined) {
    if (input.from !== undefined || input.to !== undefined) return 'Give either `at` (one frame) or `from` and `to` (a spread), not both.';
    return [round(input.at)];
  }
  if (input.from === undefined || input.to === undefined) return 'Give `at` for one frame, or both `from` and `to` for a spread.';
  if (!(input.to > input.from)) return '`to` must be after `from`.';
  const count = Math.min(FRAME_VIEW_MAX, Math.max(2, Math.round(input.count ?? 6)));
  const step = (input.to - input.from) / (count - 1);
  return Array.from({ length: count }, (_, i) => round(input.from! + step * i));
}

export interface TimelinePicture {
  /** The file whose picture is on screen, and the time inside it. */
  asset?: StudioMediaAsset;
  sourceSeconds?: number;
  /** Shots playing at this moment: on screen in the Studio, not in this picture. */
  shots: string[];
}

/** What plays at `seconds` on the timeline: the top footage or image clip
 *  under it (hidden lanes left out) and the shots over it. */
export function timelinePictureAt(
  timeline: StudioTimeline,
  assets: readonly StudioMediaAsset[],
  shots: readonly Pick<StudioShot, 'id' | 'name'>[],
  seconds: number,
): TimelinePicture {
  const result: TimelinePicture = { shots: [] };
  for (const track of timeline.tracks) {
    if (track.hidden) continue;
    for (const clip of track.clips) {
      if (seconds < clip.timelineStart || seconds >= clip.timelineStart + clip.duration) continue;
      if (clip.tsx) {
        result.shots.push(shots.find((s) => s.id === clip.tsx?.shotId)?.name || clip.tsx.shotId);
        continue;
      }
      if (result.asset || !PICTURE_KINDS.has(clip.kind) || !clip.assetId) continue;
      const asset = assets.find((a) => a.id === clip.assetId);
      if (!asset) continue;
      result.asset = asset;
      result.sourceSeconds = round((clip.sourceIn ?? 0) + (seconds - clip.timelineStart) * (clip.speed ?? 1));
    }
  }
  return result;
}

/** The size to show a picture at: its longest side at most FRAME_VIEW_SIDE, even numbers. */
export function frameViewSize(width: number, height: number): { width: number; height: number } | null {
  if (!(width > 0) || !(height > 0)) return null;
  const scale = Math.min(1, FRAME_VIEW_SIDE / Math.max(width, height));
  const even = (n: number) => Math.max(2, Math.round((n * scale) / 2) * 2);
  return { width: even(width), height: even(height) };
}

export function frameViewArgs(asset: StudioMediaAsset, seconds: number, output: string): string[] {
  const size = frameViewSize(asset.probe.width ?? 0, asset.probe.height ?? 0);
  const seek = asset.kind === 'image' ? [] : ['-ss', Math.max(0, seconds).toFixed(3)];
  return [
    ...seek,
    '-i', toFfmpegPath(asset.path),
    '-frames:v', '1',
    ...(size ? ['-vf', `scale=${size.width}:${size.height}`] : []),
    '-q:v', '5',
    toFfmpegPath(output),
  ];
}

/** One frame of the asset as a small JPEG. Throws when the file gives no picture there. */
export async function grabFrameView(asset: StudioMediaAsset, seconds: number, signal?: AbortSignal): Promise<Buffer> {
  const duration = asset.probe.duration ?? 0;
  // The very end of a file has no frame to decode: step back inside it.
  const at = asset.kind === 'image' ? 0 : Math.min(Math.max(0, seconds), Math.max(0, duration - 0.05));
  await ensureTempDir();
  const output = path.join(getTempDir(), `frame-view-${crypto.randomUUID()}.jpg`);
  try {
    await runFfmpeg(frameViewArgs(asset, at, output), signal ? { signal } : {});
    return await fs.readFile(output);
  } finally {
    await fs.rm(output, { force: true });
  }
}
