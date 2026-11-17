// A word whisper.cpp stamped with no duration stays in the captions (A-inv-2).
// The fixtures are the two shapes measured in a real talk: a 0 ms word and a
// 20 ms word, each stamped at the instant the next word begins. No whisper run.
import { describe, expect, it } from 'vitest';
import type { StudioClip, StudioTimeline } from '../types/studio';
import { deriveCaptionGroups, deriveCaptionSegments, type SourceWord } from './caption-words';
import { withSpokenSpans } from './spoken-spans';

const words = (...spec: Array<[string, number, number]>): SourceWord[] =>
  spec.map(([text, start, end]) => ({ text, start, end }));

function clip(over: Partial<StudioClip> = {}): StudioClip {
  return { id: 'c1', kind: 'video', assetId: 'a1', timelineStart: 0, duration: 10, sourceIn: 0, ...over };
}

const master = (...clips: StudioClip[]): StudioTimeline => ({ tracks: [{ id: 'v1', kind: 'video', name: 'V1', clips }] });

/** "is" has no duration and sits where "simple." is about to begin; it was said in the 0.8 s before. */
const TALK = words(['idea', 6.34, 7.02], ['is', 7.82, 7.82], ['simple.', 7.98, 9.31]);
const source = (list: SourceWord[]) => new Map([['a1', list]]);

describe('withSpokenSpans', () => {
  it('gives a durationless word the silence before it and touches no other word', () => {
    const out = withSpokenSpans(TALK);
    expect(out).toEqual(words(['idea', 6.34, 7.02], ['is', 7.02, 7.82], ['simple.', 7.98, 9.31]));
    expect(out[0]).toBe(TALK[0]);
    expect(out[2]).toBe(TALK[2]);
  });

  it('treats a 20 ms stamp the same way, and claims at most one second', () => {
    const out = withSpokenSpans(words(['hear', 15, 15.4], ['the', 18.05, 18.07], ['speech', 18.07, 19.02]));
    expect(out[1].start).toBeCloseTo(17.05, 6);
    expect(out[1].end).toBe(18.07);
  });

  // X152: this test used to pin "returned as stamped", and the captions then dropped the word.
  it('gives a word with nothing silent before it 50 ms past its stamp when no word follows', () => {
    const tight = words(['a', 1, 2], ['b', 2, 2]);
    expect(withSpokenSpans(tight)).toEqual(words(['a', 1, 2], ['b', 2, 2.05]));
  });

  it('changes nothing when run a second time', () => {
    const once = withSpokenSpans(TALK);
    expect(withSpokenSpans(once)).toEqual(once);
  });
});

describe('withSpokenSpans: a single word with too little silence before it (X152)', () => {
  const NO_GAP = words(['a', 1, 2], ['b', 2, 2], ['c', 2, 3]);
  const SMALL_GAP = words(['a', 1, 2], ['b', 2.02, 2.02], ['c', 2.02, 3]);
  const STAMP_20MS = words(['a', 1, 2], ['the', 2, 2.02], ['speech', 2.02, 3]);
  const SHORT_LENDER = words(['a', 1, 2], ['b', 2, 2], ['c', 2, 2.08]);
  const NOTHING_TO_LEND = words(['a', 1, 2], ['b', 2, 2], ['c', 2, 2.05]);
  const AT_START = words(['So', 0, 0], ['idea', 0, 1.2]);

  it('with no gap at all it gets 50 ms, borrowed from the start of the next timed word', () => {
    const out = withSpokenSpans(NO_GAP);
    expect(out).toEqual(words(['a', 1, 2], ['b', 2, 2.05], ['c', 2.05, 3]));
    expect(out[0]).toBe(NO_GAP[0]);
  });

  it('a gap under 50 ms is used first, and only the rest is borrowed', () => {
    expect(withSpokenSpans(SMALL_GAP)).toEqual(words(['a', 1, 2], ['b', 2, 2.05], ['c', 2.05, 3]));
  });

  it('a 20 ms stamp with no gap is stretched to 50 ms the same way', () => {
    expect(withSpokenSpans(STAMP_20MS)).toEqual(words(['a', 1, 2], ['the', 2, 2.05], ['speech', 2.05, 3]));
  });

  it('never leaves the lending word shorter than 50 ms: the word takes what it can lend', () => {
    expect(withSpokenSpans(SHORT_LENDER)).toEqual(words(['a', 1, 2], ['b', 2, 2.03], ['c', 2.03, 2.08]));
  });

  it('stays as stamped when the next word can lend nothing (X153)', () => {
    const out = withSpokenSpans(NOTHING_TO_LEND);
    expect(out[1]).toBe(NOTHING_TO_LEND[1]);
    expect(out[2]).toBe(NOTHING_TO_LEND[2]);
  });

  it('at the very start of the transcript it takes the first 50 ms', () => {
    expect(withSpokenSpans(AT_START)).toEqual(words(['So', 0, 0.05], ['idea', 0.05, 1.2]));
  });

  it('changes nothing when run a second time, in each of these shapes', () => {
    for (const shape of [NO_GAP, SMALL_GAP, STAMP_20MS, SHORT_LENDER, NOTHING_TO_LEND, AT_START]) {
      const once = withSpokenSpans(shape);
      expect(withSpokenSpans(once)).toEqual(once);
    }
  });

  it('keeps the word in the captions, with no gap and with a small one', () => {
    const texts = (list: SourceWord[]) => deriveCaptionSegments(master(clip()), source(list))[0].words.map((w) => w.text);
    expect(texts(NO_GAP)).toEqual(['a', 'b', 'c']);
    expect(texts(SMALL_GAP)).toEqual(['a', 'b', 'c']);
  });
});

describe('withSpokenSpans: several words stamped at one instant (X135)', () => {
  const TWO = words(['idea', 6.34, 7.02], ['is', 7.82, 7.82], ['so', 7.82, 7.82], ['simple.', 7.98, 9.31]);
  const THREE = words(['hear', 17, 17.47], ['the', 18.05, 18.07], ['a', 18.07, 18.07], ['big', 18.07, 18.07], ['speech', 18.07, 19.02]);
  const AT_START = words(['So', 0.5, 0.5], ['the', 0.5, 0.5], ['idea', 0.5, 1.2]);
  const NO_GAP = words(['a', 1, 2], ['b', 2, 2], ['c', 2, 2], ['d', 2, 3]);
  const SMALL_GAP = words(['a', 1, 2], ['b', 2.06, 2.06], ['c', 2.06, 2.06], ['d', 2.06, 3]);
  const SHORT_LENDER = words(['a', 1, 2], ['b', 2, 2], ['c', 2, 2], ['d', 2, 2.09]);
  const AT_END = words(['a', 1, 2], ['b', 2, 2], ['c', 2, 2]);

  it('two such words share the gap before them evenly, in order; the timed words on both sides are untouched', () => {
    const out = withSpokenSpans(TWO);
    expect(out).toEqual(words(['idea', 6.34, 7.02], ['is', 7.02, 7.42], ['so', 7.42, 7.82], ['simple.', 7.98, 9.31]));
    expect(out[0]).toBe(TWO[0]);
    expect(out[3]).toBe(TWO[3]);
  });

  it('three such words split it in three; a 20 ms stamp belongs to the same run', () => {
    const out = withSpokenSpans(THREE);
    expect(out.slice(1, 4)).toEqual(words(['the', 17.47, 17.67], ['a', 17.67, 17.87], ['big', 17.87, 18.07]));
    expect(out[4]).toBe(THREE[4]);
  });

  it('claims at most one second for the whole run', () => {
    const out = withSpokenSpans(words(['hear', 15, 15.4], ['the', 18, 18], ['speech', 18, 18], ['now', 18.1, 19]));
    expect(out.slice(1, 3)).toEqual(words(['the', 17, 17.5], ['speech', 17.5, 18]));
  });

  it('a run at the very start shares the time from zero', () => {
    expect(withSpokenSpans(AT_START)).toEqual(words(['So', 0, 0.25], ['the', 0.25, 0.5], ['idea', 0.5, 1.2]));
  });

  it('with no gap at all each word gets 50 ms, borrowed from the start of the next timed word', () => {
    expect(withSpokenSpans(NO_GAP)).toEqual(words(['a', 1, 2], ['b', 2, 2.05], ['c', 2.05, 2.1], ['d', 2.1, 3]));
  });

  it('a gap too small for every word is used first, and only the rest is borrowed', () => {
    expect(withSpokenSpans(SMALL_GAP)).toEqual(words(['a', 1, 2], ['b', 2, 2.05], ['c', 2.05, 2.1], ['d', 2.1, 3]));
  });

  it('never leaves the lending word shorter than 50 ms: the run shares what it can lend', () => {
    expect(withSpokenSpans(SHORT_LENDER)).toEqual(words(['a', 1, 2], ['b', 2, 2.02], ['c', 2.02, 2.04], ['d', 2.04, 2.09]));
  });

  it('a run after the last timed word, with no gap, takes 50 ms each past its stamp', () => {
    expect(withSpokenSpans(AT_END)).toEqual(words(['a', 1, 2], ['b', 2, 2.05], ['c', 2.05, 2.1]));
  });

  it('changes nothing when run a second time, in each of these shapes', () => {
    for (const shape of [TWO, THREE, AT_START, NO_GAP, SMALL_GAP, SHORT_LENDER, AT_END]) {
      const once = withSpokenSpans(shape);
      expect(withSpokenSpans(once)).toEqual(once);
    }
  });

  it('keeps every word of the run in the captions, with a gap and without one', () => {
    const texts = (list: SourceWord[]) => deriveCaptionSegments(master(clip()), source(list))[0].words.map((w) => w.text);
    expect(texts(TWO)).toEqual(['idea', 'is', 'so', 'simple.']);
    expect(texts(NO_GAP)).toEqual(['a', 'b', 'c', 'd']);
  });
});

describe('captions and a word stamped with no duration', () => {
  it('keeps a 0 ms word between two timed words, on the gap before it; its neighbours keep their timings', () => {
    expect(deriveCaptionSegments(master(clip()), source(TALK))).toEqual([
      {
        clipId: 'c1',
        words: [
          { text: 'idea', start: 6.34, end: 7.02 },
          { text: 'is', start: 7.02, end: 7.82 },
          { text: 'simple.', start: 7.98, end: 9.31 },
        ],
      },
    ]);
  });

  it('shows it in the cue: one group reads "idea is simple." from the first word to the last', () => {
    const groups = deriveCaptionGroups(master(clip()), source(TALK), 4);
    expect(groups.map((g) => g.words.map((w) => w.text).join(' '))).toEqual(['idea is simple.']);
    expect(groups[0]).toMatchObject({ start: 6.34, end: 9.31 });
  });

  it('re-bases the borrowed span like any other word (a clip that is moved and sped up)', () => {
    const [segment] = deriveCaptionSegments(master(clip({ timelineStart: 20, sourceIn: 6, duration: 2, speed: 2 })), source(TALK));
    expect(segment.words.map((w) => w.text)).toEqual(['idea', 'is', 'simple.']);
    expect(segment.words[1].start).toBeCloseTo(20.51, 3);
    expect(segment.words[1].end).toBeCloseTo(20.91, 3);
  });

  it('does not change a transcript whose words all have a duration', () => {
    const plain = words(['one', 0, 0.4], ['two', 0.5, 0.9], ['three', 2, 2.4]);
    expect(deriveCaptionSegments(master(clip()), source(plain))[0].words).toEqual(plain);
  });
});
