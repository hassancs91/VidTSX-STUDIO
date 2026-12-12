// Feedback follows the video: an item is found again through its anchors
// after a move, a cut, an insert, a split and an undo; a moment that was cut
// out is marked and put at the cut; an item with nothing to follow is left.
import { describe, expect, it } from 'vitest';
import type { StudioFeedbackAnchor, StudioFeedbackItem } from '@shared/types/studio-feedback';
import type { StudioClip, StudioTimeline } from '../types';
import { feedbackMoves, placeFeedbackItem } from './feedback-follow';

const FPS = 30;
const clip = (over: Partial<StudioClip> & { id: string }): StudioClip => ({
  kind: 'video', assetId: 'talk', timelineStart: 0, duration: 10, sourceIn: 0, ...over,
});
const timeline = (...clips: StudioClip[]): StudioTimeline => ({
  tracks: [{ id: 'v1', kind: 'video', name: 'Main', clips }],
});
const talkAt = (sourceTime: number, clipId = 'a'): StudioFeedbackAnchor => ({
  clipId, trackId: 'v1', kind: 'video', assetId: 'talk', sourceTime,
});
const item = (over: Partial<StudioFeedbackItem>): StudioFeedbackItem => ({
  id: 1, time: 0, frame: 0, text: '', status: 'open', createdAt: '', updatedAt: '', ...over,
});

const whole = timeline(clip({ id: 'a' }));
const note = item({ time: 7, anchors: [talkAt(7)] });

describe('placeFeedbackItem', () => {
  it('leaves an item where it is while nothing moved', () => {
    expect(placeFeedbackItem(note, whole, FPS)).toEqual({ time: 7, cutOut: false });
    expect(feedbackMoves([note], whole, FPS)).toEqual([]);
  });

  it('moves with its clip when the clip is moved or pushed by an insert', () => {
    const pushed = timeline(clip({ id: 'intro', assetId: 'intro', duration: 3 }), clip({ id: 'a', timelineStart: 3 }));
    expect(placeFeedbackItem(note, pushed, FPS)).toEqual({ time: 10, cutOut: false });
    expect(feedbackMoves([note], pushed, FPS)).toEqual([{ id: 1, place: { time: 10, end: null, cutOut: false } }]);
  });

  it('moves earlier when a cut before it closes up, finding its moment in the new piece', () => {
    // 2–5 s of the source removed: the first piece keeps the id, the rest is a new clip.
    const cut = timeline(clip({ id: 'a', duration: 2 }), clip({ id: 'b', timelineStart: 2, duration: 5, sourceIn: 5 }));
    expect(placeFeedbackItem(note, cut, FPS)).toEqual({ time: 4, cutOut: false });
  });

  it('marks an item whose moment was cut out, puts it at the cut, and an undo brings it back', () => {
    const cut = timeline(clip({ id: 'a', duration: 6 }), clip({ id: 'b', timelineStart: 6, duration: 2, sourceIn: 8 }));
    const placed = placeFeedbackItem(note, cut, FPS);
    expect(placed).toEqual({ time: 6, cutOut: true });
    // What the store then holds, read against the timeline an undo restores.
    const stored = item({ ...note, time: 6, cutOut: true });
    expect(feedbackMoves([stored], whole, FPS)).toEqual([{ id: 1, place: { time: 7, end: null, cutOut: false } }]);
  });

  it('puts a lost moment at the end of what is left when nothing of the file follows it', () => {
    expect(placeFeedbackItem(note, timeline(clip({ id: 'a', duration: 4 })), FPS)).toEqual({ time: 4, cutOut: true });
  });

  it('keeps the time, marked, when the clip is gone from the timeline altogether', () => {
    expect(placeFeedbackItem(note, timeline(clip({ id: 'x', assetId: 'other' })), FPS)).toEqual({ time: 7, cutOut: true });
  });

  it('reads the time inside a sped-up clip', () => {
    const fast = timeline(clip({ id: 'a', timelineStart: 1, duration: 5, speed: 2 }));
    expect(placeFeedbackItem(note, fast, FPS)).toEqual({ time: 4.5, cutOut: false });
  });

  it('follows the picture before the sound, and a shot by its frame', () => {
    const shotNote = item({
      time: 1,
      anchors: [
        { clipId: 'm', trackId: 'a1', kind: 'audio', assetId: 'music', sourceTime: 1 },
        { clipId: 's', trackId: 'v2', kind: 'tsx', shotId: 'title', shotFrame: 30 },
      ],
    });
    const moved: StudioTimeline = {
      tracks: [
        { id: 'v2', kind: 'overlay', name: 'Shots', clips: [{ id: 's', kind: 'tsx', timelineStart: 4, duration: 3, tsx: { shotId: 'title', mode: 'overlay' } } as StudioClip] },
        { id: 'a1', kind: 'audio', name: 'Music', clips: [clip({ id: 'm', kind: 'audio', assetId: 'music' })] },
      ],
    };
    expect(placeFeedbackItem(shotNote, moved, FPS)).toEqual({ time: 5, cutOut: false });
  });

  it('keeps a still picture note on its clip', () => {
    const still = item({ time: 3, anchors: [{ clipId: 'p', trackId: 'v1', kind: 'image', assetId: 'photo', sourceTime: 3 }] });
    const shorter = timeline(clip({ id: 'p', kind: 'image', assetId: 'photo', timelineStart: 10, duration: 2, sourceIn: undefined }));
    expect(placeFeedbackItem(still, shorter, FPS)).toEqual({ time: 10 + 59 / 30, cutOut: false });
  });

  it('shrinks a range when a cut takes its middle, and drops the end when nothing is left of it', () => {
    const range = item({ time: 2, end: 8, anchors: [talkAt(2)], endAnchors: [talkAt(8 - 1 / FPS)] });
    expect(placeFeedbackItem(range, whole, FPS)).toEqual({ time: 2, end: 8, cutOut: false });
    const middleCut = timeline(clip({ id: 'a', duration: 4 }), clip({ id: 'b', timelineStart: 4, duration: 4, sourceIn: 6 }));
    expect(placeFeedbackItem(range, middleCut, FPS)).toEqual({ time: 2, end: 6, cutOut: false });
    const allCut = timeline(clip({ id: 'a', duration: 1 }), clip({ id: 'b', timelineStart: 1, duration: 1, sourceIn: 9 }));
    expect(placeFeedbackItem(range, allCut, FPS)).toEqual({ time: 1, cutOut: true });
    expect(feedbackMoves([range], allCut, FPS)).toEqual([{ id: 1, place: { time: 1, end: null, cutOut: true } }]);
  });

  it('keeps the length of a range that was made before ends had anchors', () => {
    const old = item({ time: 7, end: 9, anchors: [talkAt(7)] });
    const pushed = timeline(clip({ id: 'a', timelineStart: 3 }));
    expect(placeFeedbackItem(old, pushed, FPS)).toEqual({ time: 10, end: 12, cutOut: false });
  });

  it('has nothing to follow for an item made over an empty part of the timeline', () => {
    expect(placeFeedbackItem(item({ time: 50 }), whole, FPS)).toBeNull();
    expect(placeFeedbackItem(item({ time: 50, anchors: [{ clipId: 'c', trackId: 'v1', kind: 'text' }] }), whole, FPS)).toBeNull();
    expect(feedbackMoves([item({ time: 50 })], timeline(), FPS)).toEqual([]);
  });
});
