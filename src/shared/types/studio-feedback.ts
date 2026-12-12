// Studio feedback (content-creator gap 33): timed notes and drawings left on
// the live preview, kept in `<project>/feedback/feedback.json` beside one PNG
// per drawing. Its own file, never part of project.json: feedback is not an
// edit (no undo step, nothing in an export), and an outside editor (Claude
// Code today, the Studio assistant later) answers it by writing `status` and
// `reply` into the same file.

export const STUDIO_FEEDBACK_VERSION = 1;
export const FEEDBACK_DIR = 'feedback';
export const FEEDBACK_FILE = 'feedback.json';

export const FEEDBACK_TOOLS = ['brush', 'arrow', 'circle', 'box'] as const;
export type StudioFeedbackTool = (typeof FEEDBACK_TOOLS)[number];

export const FEEDBACK_LIMITS = {
  items: 2000,
  textChars: 5000,
  strokes: 300,
  pointsPerStroke: 4000,
  anchors: 40,
  nameChars: 200,
  imageBytes: 30 * 1024 * 1024,
  /** Longest side of a capture rectangle, in CSS pixels. */
  captureSide: 10_000,
} as const;

/** One mark. Points and the line width are fractions of the frame (0 to 1),
 *  so a drawing means the same at any preview size. */
export interface StudioFeedbackStroke {
  tool: StudioFeedbackTool;
  /** `#rrggbb`. */
  color: string;
  /** Line width as a fraction of the frame width. */
  w: number;
  /** Brush: the path. Arrow, circle, box: the first and last point. */
  pts: [number, number][];
}

/** What was under the playhead when the item was made, so the reader knows
 *  which file the note is about even after clips move. */
export interface StudioFeedbackAnchor {
  clipId: string;
  trackId: string;
  /** The clip's kind: video, audio, image, tsx… */
  kind: string;
  /** TSX clips: the shot, the version that was showing, and the frame inside it. */
  shotId?: string;
  shotVersion?: number;
  shotFrame?: number;
  /** Media clips: the asset and the time inside its source file, in seconds. */
  assetId?: string;
  sourceTime?: number;
  /** The shot's or asset's display name. */
  name?: string;
}

export type StudioFeedbackStatus = 'open' | 'done';

export interface StudioFeedbackItem {
  id: number;
  /** Seconds on the project timeline. */
  time: number;
  /** End of a range, in seconds; absent for one moment. */
  end?: number;
  /** `time` as a frame number at the project's fps (written on every save). */
  frame: number;
  text: string;
  status: StudioFeedbackStatus;
  /** Written by whoever applied the note. */
  reply?: string;
  createdAt: string;
  updatedAt: string;
  /** Ink on the frame at `time`. */
  drawing?: { strokes: StudioFeedbackStroke[] };
  /** Project-relative path of the frame with the ink on it, e.g. `feedback/3.png`. */
  image?: string;
  anchors?: StudioFeedbackAnchor[];
  /** A range: what was under its LAST frame, so the end follows the video too. */
  endAnchors?: StudioFeedbackAnchor[];
  /** The moment the item is about is no longer on the timeline (cut out or
   *  deleted). `time` is then the place of the cut; the anchors still name the
   *  moment, so an undo brings the item back to it. */
  cutOut?: true;
  /** The review card (proposal id) the answer waits in. The item stays open
   *  until that card is applied; a rejected card leaves it open. */
  card?: string;
  /** The user rejected the review card the answer waited in: nothing changed
   *  and the item is open. `reply` still says what was proposed. Goes away
   *  with the next answer or the user's own done mark. */
  cardRejected?: true;
}

/** The picture the times and fractions refer to. */
export interface StudioFeedbackFormat {
  fps: number;
  width: number;
  height: number;
}

export interface StudioFeedbackDoc extends StudioFeedbackFormat {
  version: typeof STUDIO_FEEDBACK_VERSION;
  _comment: string;
  projectId: string;
  updatedAt: string;
  items: StudioFeedbackItem[];
}

/** What the editor sends to create or change one item. No `id` creates one
 *  (`time` is then required). Fields left out stay as they are on disk, so a
 *  reply written from outside is never lost to a stale editor. */
export interface StudioFeedbackItemPatch {
  id?: number;
  time?: number;
  /** `null` turns a range back into one moment. */
  end?: number | null;
  text?: string;
  status?: StudioFeedbackStatus;
  /** `null` removes the drawing and its PNG. */
  drawing?: { strokes: StudioFeedbackStroke[] } | null;
  anchors?: StudioFeedbackAnchor[];
  /** With `end`: the anchors of the range's last frame. */
  endAnchors?: StudioFeedbackAnchor[];
}

/** What became of the review card an answer waits in. */
export type StudioFeedbackCardOutcome = 'applied' | 'rejected' | 'reopened' | 'gone';

/** One item brought in line with the edit: where its moment is on the
 *  timeline now, and what became of the review card its answer waits in. */
export interface StudioFeedbackSyncChange {
  id: number;
  /** `end: null` = no range left (its anchors stay, so an undo restores it). */
  place?: { time: number; end: number | null; cutOut: boolean };
  card?: StudioFeedbackCardOutcome;
}

export const FEEDBACK_FILE_COMMENT =
  'Feedback left in VidTSX Studio on the live preview of this project. Times are seconds on the project ' +
  'timeline; `frame` is the same moment as a frame number. Drawing points are fractions (0 to 1) of the frame. ' +
  '`image` is the frame with the drawing on it: look at it before acting. `anchors` name the clips, shots and ' +
  'assets that were under the playhead, and the Studio moves `time` and `end` with them when the edit changes ' +
  '(`cutOut`: that moment is no longer on the timeline). `card`: the answer waits in a review card in the Studio; `cardRejected`: the person rejected that card, so the ' +
  '`reply` was proposed and not done. A `reply` says only what was changed: the state is in `status`, `card` and `cardRejected`. To answer an item set its `status` to "done" and write a `reply`; ' +
  'change nothing else.';
