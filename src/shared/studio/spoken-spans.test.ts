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

  it('leaves a word as it is when nothing was silent before it', () => {
    const tight = words(['a', 1, 2], ['b', 2, 2]);
    expect(withSpokenSpans(tight)[1]).toBe(tight[1]);
  });

  it('changes nothing when run a second time', () => {
    const once = withSpokenSpans(TALK);
    expect(withSpokenSpans(once)).toEqual(once);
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
