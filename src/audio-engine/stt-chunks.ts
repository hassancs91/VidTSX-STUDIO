/**
 * Cut long audio for offline speech-to-text (T87). Whisper hears at most 30 s per
 * decode, so a whole file handed over in one piece came back as the first ~30 s
 * only. The audio is cut into pieces of at most `maxSeconds`, each cut placed at
 * the quietest 20 ms frame of the last `searchSeconds` of the window so a cut
 * rarely lands inside a word. Pure: sample indices in, sample indices out.
 */
import type { SttSegment } from './types';

export interface AudioPiece {
  /** First sample of the piece (inclusive). */
  start: number;
  /** One past the last sample of the piece. */
  end: number;
}

export const WHISPER_WINDOW_SECONDS = 30;
const SEARCH_SECONDS = 5;
const FRAME_SECONDS = 0.02;

function frameEnergy(samples: Float32Array, from: number, to: number): number {
  let sum = 0;
  for (let i = from; i < to; i++) sum += samples[i] * samples[i];
  return sum;
}

/** Plan the pieces of `samples`; one piece when it already fits. */
export function planAudioPieces(
  samples: Float32Array,
  sampleRate: number,
  maxSeconds = WHISPER_WINDOW_SECONDS,
  searchSeconds = SEARCH_SECONDS,
): AudioPiece[] {
  const total = samples.length;
  const maxLen = Math.max(1, Math.floor(maxSeconds * sampleRate));
  const frame = Math.max(1, Math.floor(FRAME_SECONDS * sampleRate));
  const search = Math.min(maxLen - frame, Math.floor(searchSeconds * sampleRate));
  const pieces: AudioPiece[] = [];
  let start = 0;
  while (total - start > maxLen) {
    const windowEnd = start + maxLen;
    let cut = windowEnd;
    if (search > 0) {
      let best = Infinity;
      // Walk the search zone frame by frame; ties go to the later frame (longer pieces).
      for (let f = windowEnd - search; f + frame <= windowEnd; f += frame) {
        const e = frameEnergy(samples, f, f + frame);
        if (e <= best) {
          best = e;
          cut = f + Math.floor(frame / 2);
        }
      }
    }
    pieces.push({ start, end: cut });
    start = cut;
  }
  if (total > start || pieces.length === 0) pieces.push({ start, end: total });
  return pieces;
}

/** Shift a piece's segment times by the piece's start, in seconds. */
export function offsetSegments(segments: SttSegment[], offsetSeconds: number): SttSegment[] {
  return segments.map((s) => ({ ...s, start: s.start + offsetSeconds, end: s.end + offsetSeconds }));
}
