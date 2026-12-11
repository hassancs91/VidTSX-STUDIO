// What the feedback screen works out from the items and the playhead: which
// ink belongs on the frame, which notes are in view, what was under the
// playhead when a note was made. Pure.

import type { SerializedTimeline } from '@shared/studio';
import type { StudioFeedbackAnchor, StudioFeedbackItem } from '@shared/types/studio-feedback';

/** A note on one moment stays in view this long while the video plays. */
const POINT_NOTE_SECONDS = 1;

export const frameOf = (seconds: number, fps: number) => Math.round(seconds * fps);
/** The time of the frame the playhead is on. */
export const snapToFrame = (seconds: number, fps: number) => frameOf(Math.max(0, seconds), fps) / fps;

/** Items whose drawing belongs to exactly this frame. A drawing is on ONE
 *  frame: it shows only while the preview stands on it. */
export function inkItemsOnFrame(items: readonly StudioFeedbackItem[], frame: number, fps: number): StudioFeedbackItem[] {
  return items.filter((i) => (i.drawing?.strokes.length ?? 0) > 0 && frameOf(i.time, fps) === frame);
}

/** Items to name over the picture at this time. */
export function notesInView(items: readonly StudioFeedbackItem[], seconds: number): StudioFeedbackItem[] {
  return items.filter((i) => {
    const end = i.end !== undefined && i.end > i.time ? i.end : i.time + POINT_NOTE_SECONDS;
    return seconds >= i.time - 0.02 && seconds < end;
  });
}

export function countOpen(items: readonly StudioFeedbackItem[]): number {
  return items.filter((i) => i.status !== 'done').length;
}

/** "1:04.37": minutes, seconds, hundredths. */
export function formatFeedbackTime(seconds: number): string {
  const t = Number.isFinite(seconds) && seconds > 0 ? seconds : 0;
  const m = Math.floor(t / 60);
  return `${m}:${(t - m * 60).toFixed(2).padStart(5, '0')}`;
}

interface NamedShot {
  id: string;
  name: string;
  activeVersion: number;
}
interface NamedAsset {
  id: string;
  /** The media file; its file name becomes the anchor's name. */
  path?: string;
}

/**
 * The clips under the playhead at `frame`, top lane first, with what each one
 * shows: a shot (its version and the frame inside it) or a media file (the
 * time inside it). The caption layer is left out: it is not a file to edit.
 */
export function anchorsAt(
  timeline: SerializedTimeline,
  frame: number,
  shots: readonly NamedShot[],
  assets: readonly NamedAsset[],
  limit = 40,
): StudioFeedbackAnchor[] {
  const anchors: StudioFeedbackAnchor[] = [];
  for (const track of timeline.tracks) {
    for (const clip of track.clips) {
      if (anchors.length >= limit) return anchors;
      if (frame < clip.from || frame >= clip.from + clip.durationInFrames) continue;
      if (clip.kind === 'caption') continue;
      const anchor: StudioFeedbackAnchor = { clipId: clip.id, trackId: track.id, kind: clip.kind };
      const into = frame - clip.from;
      if (clip.tsx) {
        const shot = shots.find((s) => s.id === clip.tsx?.shotId);
        anchor.shotId = clip.tsx.shotId;
        anchor.shotFrame = into + (clip.trimBefore ?? 0);
        if (shot) {
          anchor.shotVersion = shot.activeVersion;
          if (shot.name) anchor.name = shot.name.slice(0, 200);
        }
      } else if (clip.assetId) {
        const asset = assets.find((a) => a.id === clip.assetId);
        anchor.assetId = clip.assetId;
        const sourceFrames = (clip.trimBefore ?? 0) + into * (clip.playbackRate ?? 1);
        anchor.sourceTime = Math.max(0, Math.round((sourceFrames / timeline.fps) * 1000) / 1000);
        const fileName = asset?.path?.split(/[\\/]/).pop();
        if (fileName) anchor.name = fileName.slice(0, 200);
      }
      anchors.push(anchor);
    }
  }
  return anchors;
}
