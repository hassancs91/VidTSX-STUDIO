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

/**
 * What is on screen at `seconds` besides one plain piece of footage: shots,
 * captions, a second picture layer, a filter, a moved clip, a transition.
 * The footage grab draws none of these; empty = the grab is the whole picture.
 */
export function onScreenBesidesFootage(
  timeline: StudioTimeline,
  shots: readonly Pick<StudioShot, 'id' | 'name'>[],
  captionsOn: boolean,
  seconds: number,
): string[] {
  const out: string[] = [];
  let pictures = 0;
  let effect = false;
  let moved = false;
  let transition = false;
  for (const track of timeline.tracks) {
    if (track.hidden) continue;
    for (const clip of track.clips) {
      const end = clip.timelineStart + clip.duration;
      if (clip.transitionOut && Math.abs(seconds - end) <= clip.transitionOut.duration / 2) transition = true;
      if (seconds < clip.timelineStart || seconds >= end) continue;
      if (clip.tsx) {
        out.push(`shot "${shots.find((s) => s.id === clip.tsx?.shotId)?.name || clip.tsx.shotId}"`);
        continue;
      }
      if (!PICTURE_KINDS.has(clip.kind)) continue;
      pictures += 1;
      if (clip.effects && clip.effects.length > 0) effect = true;
      if (clip.transform) moved = true;
    }
  }
  if (pictures > 1) out.push('a second picture layer');
  if (effect) out.push('a filter or effect');
  if (moved) out.push('a moved or resized clip');
  if (transition) out.push('a transition');
  if (captionsOn && pictures > 0) out.push('captions');
  return out;
}

/** The size to show a picture at: its longest side at most FRAME_VIEW_SIDE, even numbers. */
export function frameViewSize(width: number, height: number): { width: number; height: number } | null {
  if (!(width > 0) || !(height > 0)) return null;
  const scale = Math.min(1, FRAME_VIEW_SIDE / Math.max(width, height));
  const even = (n: number) => Math.max(2, Math.round((n * scale) / 2) * 2);
  return { width: even(width), height: even(height) };
}

// A requested time is rounded to the millisecond, so it can sit just before the
// frame it names: this share of a frame still counts as that frame.
const FRAME_SLACK = 0.1;

/** Seconds inside the file, stepped back from the very end: no frame is left to decode there. */
function insideFile(asset: StudioMediaAsset, seconds: number): number {
  return Math.min(Math.max(0, seconds), Math.max(0, (asset.probe.duration ?? 0) - 0.05));
}

/** When the frame playing at `seconds` starts and ends, for a video of known frame rate. */
export function frameViewSpan(asset: StudioMediaAsset, seconds: number): { start: number; end: number } | null {
  const fps = asset.probe.fps ?? 0;
  if (asset.kind !== 'video' || !(fps > 0)) return null;
  const frame = Math.floor(insideFile(asset, seconds) * fps + FRAME_SLACK);
  return { start: round(frame / fps), end: round((frame + 1) / fps) };
}

/**
 * ffmpeg's seek gives the first frame AT OR AFTER its time, which for a moment
 * between two frames is the next one. Asking for almost one frame earlier
 * gives the frame that is playing at that moment.
 */
function seekSeconds(asset: StudioMediaAsset, seconds: number): number {
  const fps = asset.probe.fps ?? 0;
  return Math.max(0, fps > 0 ? seconds - (1 - FRAME_SLACK) / fps : seconds);
}

export function frameViewArgs(asset: StudioMediaAsset, seconds: number, output: string): string[] {
  const size = frameViewSize(asset.probe.width ?? 0, asset.probe.height ?? 0);
  const seek = asset.kind === 'image' ? [] : ['-ss', seekSeconds(asset, seconds).toFixed(3)];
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
  const at = asset.kind === 'image' ? 0 : insideFile(asset, seconds);
  await ensureTempDir();
  const output = path.join(getTempDir(), `frame-view-${crypto.randomUUID()}.jpg`);
  try {
    await runFfmpeg(frameViewArgs(asset, at, output), signal ? { signal } : {});
    return await fs.readFile(output);
  } finally {
    await fs.rm(output, { force: true });
  }
}
