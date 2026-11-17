// Words whisper.cpp stamped with no duration to speak of.
//
// whisper.cpp stamps some real words 0–20 ms long, at the instant the NEXT
// word begins ("idea 6.34–7.02 | is 7.82–7.82 | simple. 7.98–9.31",
// "the 18.05–18.07 | speech 18.07–19.02"): the word was spoken in the gap
// before its stamp. A caption word needs a span to be shown and lit, so the
// word takes that gap. No other word's timing changes.
//
// The Transcript panel applies the same rule with the same two numbers
// (`withSpokenSpans` in the studio feature's transcript-doc.ts), so a word sits
// at the same place in the panel and in the captions.

import type { SourceWord } from './caption-words';

/** How far back a durationless word may claim the silence before it, seconds. */
const MAX_BACKFILL_SECONDS = 1;
/** Nobody says a word in less than this: a shorter stamp is the engine giving up, not speech. */
const MIN_SPOKEN_SECONDS = 0.05;

/**
 * Each durationless word starts where the word before it ended (at most one
 * second earlier than its stamp). A word with nothing silent before it is
 * returned as it is. Running the result through again changes nothing.
 */
export function withSpokenSpans(words: readonly SourceWord[]): SourceWord[] {
  return words.map((word, i) => {
    if (word.end - word.start >= MIN_SPOKEN_SECONDS) return word;
    const previousEnd = i > 0 ? words[i - 1].end : 0;
    const start = Math.max(Math.min(previousEnd, word.start), word.start - MAX_BACKFILL_SECONDS, 0);
    return start < word.start ? { ...word, start } : word;
  });
}
