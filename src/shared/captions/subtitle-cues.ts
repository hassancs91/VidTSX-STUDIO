/**
 * Transcript segments → subtitle-sized cues for the SRT/VTT exports.
 *
 * With speakers on, AssemblyAI returns each speaker TURN as one segment, so a
 * cue could run for minutes. A segment that is too long (time or characters)
 * and has per-word times is split on those times: sentence ends and pauses
 * first, then clause punctuation or the widest gap, then the hard caps. Every
 * cue keeps its segment's speaker; cues never span two segments, so they never
 * cross a speaker change. Segments without words, and segments that already
 * fit, stay one cue with their text untouched (the pre-X-T1a output).
 */

import type { CaptionWord, TranscriptSegment } from '@shared/ipc/types';

/** Usual broadcast/streaming subtitle limits. */
export const SUBTITLE_CUE_LIMITS = {
  maxLineChars: 42,
  maxLines: 2,
  maxSeconds: 7,
  /** A silence at least this long between two words always ends the cue. */
  pauseSeconds: 0.7,
  /** A gap this wide is a usable break point when a cue must be cut. */
  softGapSeconds: 0.25,
} as const;

export interface SubtitleCue {
  start: number;
  end: number;
  /** One or two display lines (one, unchanged, for a segment that was not split). */
  lines: string[];
  speaker?: string;
}

const SENTENCE_END = /[.!?…]["'”’)\]]?$/;
const CLAUSE_END = /[,;:—–-]["'”’)\]]?$/;

function joinWords(words: CaptionWord[]): string {
  return words
    .map((w) => w.text.trim())
    .filter((t) => t.length > 0)
    .join(' ')
    .replace(/\s+([.,!?;:])/g, '$1');
}

/** Characters the "Speaker: " prefix takes on the first line (SRT shows it there). */
function labelChars(speaker: string | undefined): number {
  return speaker ? speaker.length + 2 : 0;
}

/** Splits text into at most two lines, as balanced as the limits allow. */
function wrapLines(text: string, firstLineBudget: number): string[] {
  const { maxLineChars } = SUBTITLE_CUE_LIMITS;
  if (text.length <= firstLineBudget) return [text];
  let best: { lines: string[]; fits: boolean; imbalance: number } | undefined;
  for (let i = text.indexOf(' '); i !== -1; i = text.indexOf(' ', i + 1)) {
    const a = text.slice(0, i);
    const b = text.slice(i + 1);
    const fits = a.length <= firstLineBudget && b.length <= maxLineChars;
    const imbalance = Math.abs(a.length + (maxLineChars - firstLineBudget) - b.length);
    if (!best || (fits && !best.fits) || (fits === best.fits && imbalance < best.imbalance)) {
      best = { lines: [a, b], fits, imbalance };
    }
  }
  return best ? best.lines : [text];
}

/** True when the text, wrapped, stays within the line limits. */
function fitsLines(text: string, firstLineBudget: number): boolean {
  const lines = wrapLines(text, firstLineBudget);
  return lines.every((line, i) => line.length <= (i === 0 ? firstLineBudget : SUBTITLE_CUE_LIMITS.maxLineChars));
}

function tooBig(words: CaptionWord[], firstLineBudget: number): boolean {
  const span = words[words.length - 1].end - words[0].start;
  return span > SUBTITLE_CUE_LIMITS.maxSeconds || !fitsLines(joinWords(words), firstLineBudget);
}

/** How many leading words of `bucket` make the best cue to close now (>= 1). */
function bestBreak(bucket: CaptionWord[], charBudget: number): number {
  const minChars = Math.floor(charBudget / 3);
  for (let n = bucket.length - 1; n >= 1; n--) {
    if (CLAUSE_END.test(bucket[n - 1].text.trim()) && joinWords(bucket.slice(0, n)).length >= minChars) {
      return n;
    }
  }
  let best = bucket.length;
  let widest: number = SUBTITLE_CUE_LIMITS.softGapSeconds;
  for (let n = Math.ceil(bucket.length / 2); n < bucket.length; n++) {
    const gap = bucket[n].start - bucket[n - 1].end;
    if (gap >= widest) {
      widest = gap;
      best = n;
    }
  }
  return best;
}

function splitSegment(seg: TranscriptSegment, words: CaptionWord[]): SubtitleCue[] {
  const { maxLineChars, maxLines, pauseSeconds } = SUBTITLE_CUE_LIMITS;
  const firstLineBudget = maxLineChars - labelChars(seg.speaker);
  const charBudget = maxLineChars * (maxLines - 1) + firstLineBudget;
  const cues: SubtitleCue[] = [];
  let bucket: CaptionWord[] = [];

  const close = (count: number) => {
    const taken = bucket.slice(0, count);
    bucket = bucket.slice(count);
    if (taken.length === 0) return;
    const start = taken[0].start;
    const end = Math.max(start, taken[taken.length - 1].end);
    const cue: SubtitleCue = { start, end, lines: wrapLines(joinWords(taken), firstLineBudget) };
    if (seg.speaker) cue.speaker = seg.speaker;
    cues.push(cue);
  };

  for (const w of words) {
    const last = bucket[bucket.length - 1];
    if (last && w.start - last.end >= pauseSeconds) close(bucket.length);
    while (bucket.length > 0 && tooBig([...bucket, w], firstLineBudget)) {
      close(bestBreak(bucket, charBudget));
    }
    bucket.push(w);
    if (SENTENCE_END.test(w.text.trim())) close(bucket.length);
  }
  close(bucket.length);
  return cues;
}

function needsSplit(seg: TranscriptSegment): boolean {
  const { maxLineChars, maxLines, maxSeconds } = SUBTITLE_CUE_LIMITS;
  return (
    seg.end - seg.start > maxSeconds ||
    seg.text.length + labelChars(seg.speaker) > maxLineChars * maxLines
  );
}

export function buildSubtitleCues(segments: TranscriptSegment[]): SubtitleCue[] {
  const cues: SubtitleCue[] = [];
  for (const seg of segments) {
    const words = (seg.words ?? []).filter((w) => w.text.trim().length > 0);
    if (words.length > 0 && needsSplit(seg)) {
      cues.push(...splitSegment(seg, words));
      continue;
    }
    const cue: SubtitleCue = { start: seg.start, end: seg.end, lines: [seg.text] };
    if (seg.speaker) cue.speaker = seg.speaker;
    cues.push(cue);
  }
  return cues;
}
