// Compares two renders of the same job: frame count, then 20 frames sampled
// evenly through the video, decoded to raw RGB and differenced byte by byte.
// Uses the full ffmpeg build (Remotion's own is stripped, see memory notes):
// exact frames are read at (N + 0.5) / fps, never on a boundary.
import { execFileSync } from 'node:child_process';

export interface FrameDiff {
  frame: number;
  meanAbs: number;
  maxAbs: number;
}

export interface CompareResult {
  framesA: number;
  framesB: number;
  samples: FrameDiff[];
  /** Same frame count and every sample's mean difference under 1/255. */
  match: boolean;
}

export const SAMPLES = 20;
const MATCH_MEAN_ABS = 1;

export function frameCount(ffprobe: string, file: string): number {
  const out = execFileSync(
    ffprobe,
    ['-v', 'error', '-count_frames', '-select_streams', 'v:0', '-show_entries', 'stream=nb_read_frames', '-of', 'csv=p=0', file],
    { encoding: 'utf8' },
  );
  const m = /\d+/.exec(out);
  return m ? Number(m[0]) : 0;
}

function frameRgb(ffmpeg: string, file: string, frame: number, fps: number): Buffer {
  return execFileSync(
    ffmpeg,
    ['-v', 'error', '-ss', ((frame + 0.5) / fps).toFixed(6), '-i', file, '-frames:v', '1', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-'],
    { maxBuffer: 64 * 1024 * 1024 },
  );
}

function diff(a: Buffer, b: Buffer): { meanAbs: number; maxAbs: number } {
  if (a.length !== b.length || a.length === 0) return { meanAbs: 255, maxAbs: 255 };
  let sum = 0;
  let max = 0;
  for (let i = 0; i < a.length; i++) {
    const d = Math.abs(a[i] - b[i]);
    sum += d;
    if (d > max) max = d;
  }
  return { meanAbs: sum / a.length, maxAbs: max };
}

export function compareRenders(bin: { ffmpeg: string; ffprobe: string }, a: string, b: string, fps: number): CompareResult {
  const framesA = frameCount(bin.ffprobe, a);
  const framesB = frameCount(bin.ffprobe, b);
  const n = Math.min(framesA, framesB);
  const samples: FrameDiff[] = [];
  for (let i = 0; i < SAMPLES; i++) {
    const frame = Math.floor(((i + 0.5) * n) / SAMPLES);
    samples.push({ frame, ...diff(frameRgb(bin.ffmpeg, a, frame, fps), frameRgb(bin.ffmpeg, b, frame, fps)) });
  }
  const match = framesA === framesB && framesA > 0 && samples.every((s) => s.meanAbs < MATCH_MEAN_ABS);
  return { framesA, framesB, samples, match };
}
