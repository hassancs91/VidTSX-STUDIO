// Feedback follows the video. An item's anchors name the moment it is about
// (a frame of a shot, a time inside a media file); this works out where that
// moment is on the timeline NOW. Nothing is remembered between edits: the
// place is always read from the anchors, so an undo puts an item back by
// itself, and a moment that was cut out comes back when the cut is undone.
// Pure.

import { spanToFrames, timeToFrame } from '@shared/studio';
import type { StudioFeedbackAnchor, StudioFeedbackItem, StudioFeedbackSyncChange } from '@shared/types/studio-feedback';
import type { StudioClip, StudioTimeline } from '../types';

/** Sound lanes come last: a note is about the picture when there is one. */
const SOUND_KINDS = new Set(['audio', 'sfx']);

interface Piece {
  clip: StudioClip;
  trackId: string;
  from: number;
  frames: number;
  trimBefore: number;
  rate: number;
}

interface Spot {
  /** Null: nothing on the timeline tells where it is; the item keeps its time. */
  frame: number | null;
  /** False: the moment itself is gone; `frame` is the place of the cut. */
  found: boolean;
}

/** The anchor's moment as a frame of its source; null when it has none to follow. */
function sourceFrame(anchor: StudioFeedbackAnchor, fps: number): number | null {
  if (anchor.shotId) return anchor.shotFrame ?? null;
  if (anchor.assetId) return anchor.sourceTime !== undefined ? anchor.sourceTime * fps : null;
  return null;
}

function piecesOf(anchor: StudioFeedbackAnchor, timeline: StudioTimeline, fps: number): Piece[] {
  const pieces: Piece[] = [];
  for (const track of timeline.tracks) {
    for (const clip of track.clips) {
      const same = anchor.shotId ? clip.tsx?.shotId === anchor.shotId : clip.assetId === anchor.assetId;
      if (!same) continue;
      const frames = spanToFrames(clip.timelineStart, clip.timelineStart + clip.duration, fps);
      if (frames <= 0) continue;
      pieces.push({
        clip,
        trackId: track.id,
        from: timeToFrame(clip.timelineStart, fps),
        frames,
        trimBefore: clip.sourceIn ? timeToFrame(clip.sourceIn, fps) : 0,
        rate: clip.speed ?? 1,
      });
    }
  }
  // The clip the note was made on first, then its own lane, then anywhere.
  const rank = (p: Piece) => (p.clip.id === anchor.clipId ? 0 : p.trackId === anchor.trackId ? 1 : 2);
  return pieces.sort((a, b) => rank(a) - rank(b) || a.from - b.from);
}

/** Where the anchor's moment plays now, or null when no clip plays it. */
function findMoment(anchor: StudioFeedbackAnchor, source: number, pieces: Piece[]): number | null {
  for (const piece of pieces) {
    const into = Math.round((source - piece.trimBefore) / piece.rate);
    if (into >= 0 && into < piece.frames) return piece.from + into;
  }
  // A still picture has no time inside it: the note stays on its clip.
  if (anchor.kind === 'image') {
    const own = pieces.find((p) => p.clip.id === anchor.clipId) ?? pieces.find((p) => p.trackId === anchor.trackId);
    if (own) return own.from + Math.min(Math.max(0, Math.round(source)), own.frames - 1);
  }
  return null;
}

/** The place of the cut: where the source carries on after the lost moment,
 *  else where it stopped before it. Null when none of it is on the timeline. */
function findJoin(anchor: StudioFeedbackAnchor, source: number, pieces: Piece[]): number | null {
  const lane = pieces.some((p) => p.trackId === anchor.trackId) ? pieces.filter((p) => p.trackId === anchor.trackId) : pieces;
  const after = lane.filter((p) => p.trimBefore > source).sort((a, b) => a.trimBefore - b.trimBefore)[0];
  if (after) return after.from;
  const before = lane.filter((p) => p.trimBefore <= source).sort((a, b) => b.trimBefore - a.trimBefore)[0];
  return before ? before.from + before.frames : null;
}

/** Null: the anchors name nothing that can be followed. */
function locate(anchors: readonly StudioFeedbackAnchor[] | undefined, timeline: StudioTimeline, fps: number): Spot | null {
  const usable = (anchors ?? [])
    .map((anchor) => ({ anchor, source: sourceFrame(anchor, fps) }))
    .filter((a): a is { anchor: StudioFeedbackAnchor; source: number } => a.source !== null)
    .sort((a, b) => Number(SOUND_KINDS.has(a.anchor.kind)) - Number(SOUND_KINDS.has(b.anchor.kind)));
  if (usable.length === 0) return null;
  const withPieces = usable.map((a) => ({ ...a, pieces: piecesOf(a.anchor, timeline, fps) }));
  for (const a of withPieces) {
    const frame = findMoment(a.anchor, a.source, a.pieces);
    if (frame !== null) return { frame, found: true };
  }
  for (const a of withPieces) {
    const frame = findJoin(a.anchor, a.source, a.pieces);
    if (frame !== null) return { frame, found: false };
  }
  return { frame: null, found: false };
}

export interface FeedbackPlace {
  time: number;
  /** Absent: one moment (or a range with nothing left of it). */
  end?: number;
  /** The moment is not on the timeline; `time` is the place of the cut. */
  cutOut: boolean;
}

/** Where the item belongs on this timeline; null when it has nothing to follow. */
export function placeFeedbackItem(item: StudioFeedbackItem, timeline: StudioTimeline, fps: number): FeedbackPlace | null {
  const start = locate(item.anchors, timeline, fps);
  if (!start) return null;
  const time = start.frame !== null ? start.frame / fps : item.time;
  const last = locate(item.endAnchors, timeline, fps);
  let end: number | undefined;
  if (last) {
    // The end's anchors name the range's LAST frame; the range ends after it.
    if (last.frame !== null) end = (last.found ? last.frame + 1 : last.frame) / fps;
    else end = item.end;
  } else if (item.end !== undefined) {
    // A range made before ends had anchors keeps its length.
    end = time + (item.end - item.time);
  }
  if (end !== undefined && end <= time) end = undefined;
  const somethingLeft = start.found || (last !== null && (last.found || end !== undefined));
  return { time, ...(end !== undefined ? { end } : {}), cutOut: !somethingLeft };
}

/** The items that are not where their moment is, with where they belong. */
export function feedbackMoves(items: readonly StudioFeedbackItem[], timeline: StudioTimeline, fps: number): StudioFeedbackSyncChange[] {
  const slack = 0.25 / fps;
  const changes: StudioFeedbackSyncChange[] = [];
  for (const item of items) {
    const place = placeFeedbackItem(item, timeline, fps);
    if (!place) continue;
    const sameEnd = place.end === undefined ? item.end === undefined : item.end !== undefined && Math.abs(place.end - item.end) <= slack;
    if (Math.abs(place.time - item.time) <= slack && sameEnd && place.cutOut === (item.cutOut === true)) continue;
    changes.push({ id: item.id, place: { time: place.time, end: place.end ?? null, cutOut: place.cutOut } });
  }
  return changes;
}
