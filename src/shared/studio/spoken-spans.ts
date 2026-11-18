// Words whisper.cpp stamped with no duration to speak of.
//
// whisper.cpp stamps some real words 0–20 ms long, at the instant the NEXT
// word begins ("idea 6.34–7.02 | is 7.82–7.82 | simple. 7.98–9.31",
// "the 18.05–18.07 | speech 18.07–19.02"): the word was spoken in the gap
// before its stamp. A caption word needs a span to be shown and lit, so the
// word takes that gap. No other word's timing changes.
//
// A RUN of such words stamped at one instant ("is 7.82–7.82 | so 7.82–7.82")
// shares that gap evenly, in order (X135). With too little silence for 50 ms
// each, or none, every word of the run gets 50 ms from where the silence began
// and the next timed word starts that much later (it keeps at least 50 ms).
// A single word is a run of one: with under 50 ms of silence before it, it
// gets its 50 ms the same way (X152).
//
// The Transcript panel keeps its OWN copy of the single-word rule, with the same
// two numbers and without the run rule or the borrowing (`withSpokenSpans` in
// src/features/studio/services/transcript-doc.ts): for a run, and for a word
// with under 50 ms of silence before it, the panel and the captions differ.
// That is on purpose (X134, dropped): the delete planner's cut decisions were
// tuned on real footage with the panel's copy (a filler stamped under 50 ms with
// no silence before it is refused as too tight to cut). Do not import this rule
// there without re-testing that fixture (useTextEdit.test.ts, "Remove fillers …
// too tight").

import type { SourceWord } from './caption-words';

/** How far back a durationless word, or a run of them, may claim the silence before it, seconds. */
const MAX_BACKFILL_SECONDS = 1;
/** Nobody says a word in less than this: a shorter stamp is the engine giving up, not speech. */
const MIN_SPOKEN_SECONDS = 0.05;
/** Float noise: 2.05 − 2 is a hair under 0.05. */
const EPSILON = 1e-9;

const durationless = (word: SourceWord): boolean => word.end - word.start < MIN_SPOKEN_SECONDS - EPSILON;
const toMs = (seconds: number): number => Math.round(seconds * 1000) / 1000;

/**
 * Each durationless word starts where the word before it ended (at most one
 * second earlier than its stamp); a run of them stamped at one instant shares
 * that time. With under 50 ms of silence for each word, one word or a run, each
 * gets 50 ms and the next timed word starts that much later.
 * Running the result through again changes nothing.
 */
export function withSpokenSpans(words: readonly SourceWord[]): SourceWord[] {
  const out = [...words];
  let i = 0;
  while (i < out.length) {
    if (!durationless(out[i])) {
      i++;
      continue;
    }
    // The run: the durationless words that follow with no silence of their own to claim.
    // Most runs are one word long.
    let count = 1;
    while (i + count < out.length && durationless(out[i + count]) && out[i + count].start - out[i + count - 1].end < MIN_SPOKEN_SECONDS - EPSILON) count++;
    const first = out[i];
    const previousEnd = i > 0 ? out[i - 1].end : 0;
    const from = Math.max(Math.min(previousEnd, first.start), first.start - MAX_BACKFILL_SECONDS, 0);
    shareRun(out, i, count, from);
    i += count;
  }
  return out;
}

/** Lays the run of `count` durationless words (one or more) that starts at index `at` over the time from `from`. */
function shareRun(out: SourceWord[], at: number, count: number, from: number): void {
  const stampEnd = out[at + count - 1].end;
  const next: SourceWord | undefined = out[at + count];
  const needed = count * MIN_SPOKEN_SECONDS;
  let end = stampEnd;
  if (stampEnd - from < needed - EPSILON) {
    // Too little silence, or none: 50 ms each, the rest borrowed from the next timed word, which
    // keeps at least 50 ms. A durationless word after the run lends nothing.
    const limit = !next ? Infinity : durationless(next) ? next.start : next.end - MIN_SPOKEN_SECONDS;
    end = Math.max(stampEnd, toMs(Math.min(from + needed, limit)));
  }
  const share = (end - from) / count;
  if (share <= EPSILON) return; // nothing to share and nothing to borrow: the words stay as stamped
  for (let k = 0; k < count; k++) {
    const start = k === 0 ? from : toMs(from + k * share);
    out[at + k] = { ...out[at + k], start, end: k === count - 1 ? end : toMs(from + (k + 1) * share) };
  }
  if (next && !durationless(next) && next.start < end) out[at + count] = { ...next, start: end };
}
