// Checks everything the feedback store is asked to keep (type, size, allowed
// values). A value that fails is refused with a plain sentence and never saved.

import {
  FEEDBACK_LIMITS,
  FEEDBACK_TOOLS,
  type StudioFeedbackAnchor,
  type StudioFeedbackFormat,
  type StudioFeedbackItem,
  type StudioFeedbackItemPatch,
  type StudioFeedbackStroke,
  type StudioFeedbackSyncChange,
} from '../../../shared/types/studio-feedback';

import { UserError } from '../../../shared/errors';

/** A refusal whose message is safe to show the user as it is. */
export class FeedbackInputError extends UserError {
  constructor(message: string) {
    super(message);
    this.name = 'FeedbackInputError';
  }
}

const COLOR_PATTERN = /^#[0-9a-fA-F]{6}$/;
const MAX_SECONDS = 24 * 60 * 60;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function finite(value: unknown, min: number, max: number): value is number {
  return typeof value === 'number' && Number.isFinite(value) && value >= min && value <= max;
}

function refuse(message: string): never {
  throw new FeedbackInputError(message);
}

export function checkFormat(value: unknown): StudioFeedbackFormat {
  if (!isRecord(value)) refuse('The project format is missing.');
  const { fps, width, height } = value;
  if (!finite(fps, 1, 240)) refuse('The frame rate must be between 1 and 240.');
  if (!finite(width, 1, 16_384) || !finite(height, 1, 16_384)) refuse('The frame size is not valid.');
  return { fps, width, height };
}

export function checkTime(value: unknown, label = 'time'): number {
  if (!finite(value, 0, MAX_SECONDS)) refuse(`The ${label} must be a number of seconds from 0 up.`);
  return value;
}

export function checkText(value: unknown, label = 'note'): string {
  if (typeof value !== 'string') refuse(`The ${label} must be text.`);
  if (value.length > FEEDBACK_LIMITS.textChars) {
    refuse(`The ${label} is longer than ${FEEDBACK_LIMITS.textChars.toLocaleString('en-US')} characters.`);
  }
  return value;
}

function checkStroke(value: unknown): StudioFeedbackStroke {
  if (!isRecord(value)) refuse('A drawing mark is not valid.');
  const { tool, color, w, pts } = value;
  if (typeof tool !== 'string' || !(FEEDBACK_TOOLS as readonly string[]).includes(tool)) {
    refuse('A drawing mark uses an unknown tool.');
  }
  if (typeof color !== 'string' || !COLOR_PATTERN.test(color)) refuse('A drawing mark has a colour that is not #rrggbb.');
  if (!finite(w, 0.0005, 0.1)) refuse('A drawing mark has a line width out of range.');
  if (!Array.isArray(pts) || pts.length < 2) refuse('A drawing mark needs at least two points.');
  if (pts.length > FEEDBACK_LIMITS.pointsPerStroke) refuse('A drawing mark has too many points.');
  const points = pts.map((p): [number, number] => {
    if (!Array.isArray(p) || p.length !== 2 || !finite(p[0], 0, 1) || !finite(p[1], 0, 1)) {
      refuse('A drawing point is outside the frame.');
    }
    return [p[0], p[1]];
  });
  return { tool: tool as StudioFeedbackStroke['tool'], color: color.toLowerCase(), w, pts: points };
}

export function checkDrawing(value: unknown): { strokes: StudioFeedbackStroke[] } {
  if (!isRecord(value) || !Array.isArray(value.strokes)) refuse('The drawing is not valid.');
  if (value.strokes.length > FEEDBACK_LIMITS.strokes) {
    refuse(`A drawing can hold at most ${FEEDBACK_LIMITS.strokes} marks.`);
  }
  return { strokes: value.strokes.map(checkStroke) };
}

function optionalName(value: unknown, label: string): string | undefined {
  if (value === undefined) return undefined;
  if (typeof value !== 'string' || value.length === 0 || value.length > FEEDBACK_LIMITS.nameChars) {
    refuse(`An anchor's ${label} is not valid.`);
  }
  return value;
}

function checkAnchor(value: unknown): StudioFeedbackAnchor {
  if (!isRecord(value)) refuse('An anchor is not valid.');
  const anchor: StudioFeedbackAnchor = {
    clipId: optionalName(value.clipId, 'clip id') ?? refuse('An anchor has no clip id.'),
    trackId: optionalName(value.trackId, 'track id') ?? refuse('An anchor has no track id.'),
    kind: optionalName(value.kind, 'kind') ?? refuse('An anchor has no kind.'),
  };
  const shotId = optionalName(value.shotId, 'shot id');
  const assetId = optionalName(value.assetId, 'asset id');
  const name = optionalName(value.name, 'name');
  if (shotId) anchor.shotId = shotId;
  if (value.shotVersion !== undefined) {
    if (!Number.isInteger(value.shotVersion) || !finite(value.shotVersion, 1, 100_000)) {
      refuse("An anchor's shot version is not valid.");
    }
    anchor.shotVersion = value.shotVersion;
  }
  if (value.shotFrame !== undefined) {
    if (!Number.isInteger(value.shotFrame) || !finite(value.shotFrame, -10_000_000, 10_000_000)) {
      refuse("An anchor's shot frame is not valid.");
    }
    anchor.shotFrame = value.shotFrame;
  }
  if (assetId) anchor.assetId = assetId;
  if (value.sourceTime !== undefined) anchor.sourceTime = checkTime(value.sourceTime, 'anchor source time');
  if (name) anchor.name = name;
  return anchor;
}

export function checkAnchors(value: unknown): StudioFeedbackAnchor[] {
  if (!Array.isArray(value)) refuse('The anchors are not valid.');
  if (value.length > FEEDBACK_LIMITS.anchors) refuse('There are too many anchors.');
  return value.map(checkAnchor);
}

export function checkStatus(value: unknown): 'open' | 'done' {
  if (value !== 'open' && value !== 'done') refuse('The status must be "open" or "done".');
  return value;
}

export function checkItemId(value: unknown): number {
  if (!Number.isInteger(value) || !finite(value, 1, 1_000_000_000)) refuse('The feedback item id is not valid.');
  return value;
}

/** The editor's request, checked field by field. */
export function checkPatch(value: unknown): StudioFeedbackItemPatch {
  if (!isRecord(value)) refuse('The feedback item is missing.');
  const patch: StudioFeedbackItemPatch = {};
  if (value.id !== undefined) patch.id = checkItemId(value.id);
  if (value.time !== undefined) patch.time = checkTime(value.time);
  if (value.end !== undefined) patch.end = value.end === null ? null : checkTime(value.end, 'end time');
  if (value.text !== undefined) patch.text = checkText(value.text);
  if (value.status !== undefined) patch.status = checkStatus(value.status);
  if (value.drawing !== undefined) patch.drawing = value.drawing === null ? null : checkDrawing(value.drawing);
  if (value.anchors !== undefined) patch.anchors = checkAnchors(value.anchors);
  if (value.endAnchors !== undefined) patch.endAnchors = checkAnchors(value.endAnchors);
  return patch;
}

/** One item as read from feedback.json, where an outside editor may have written. */
export function checkStoredItem(value: unknown, fps: number): StudioFeedbackItem {
  if (!isRecord(value)) refuse('An item in feedback.json is not valid.');
  const time = checkTime(value.time);
  const item: StudioFeedbackItem = {
    id: checkItemId(value.id),
    time,
    frame: Math.round(time * fps),
    text: value.text === undefined ? '' : checkText(value.text),
    status: value.status === undefined ? 'open' : checkStatus(value.status),
    createdAt: typeof value.createdAt === 'string' ? value.createdAt.slice(0, 40) : '',
    updatedAt: typeof value.updatedAt === 'string' ? value.updatedAt.slice(0, 40) : '',
  };
  if (value.end !== undefined && value.end !== null) {
    const end = checkTime(value.end, 'end time');
    if (end > time) item.end = end;
  }
  if (value.reply !== undefined && value.reply !== null) item.reply = checkText(value.reply, 'reply');
  if (value.drawing !== undefined && value.drawing !== null) {
    const drawing = checkDrawing(value.drawing);
    if (drawing.strokes.length > 0) item.drawing = drawing;
  }
  if (typeof value.image === 'string' && /^feedback\/\d+\.png$/.test(value.image)) item.image = value.image;
  if (value.anchors !== undefined && value.anchors !== null) item.anchors = checkAnchors(value.anchors);
  if (value.endAnchors !== undefined && value.endAnchors !== null) item.endAnchors = checkAnchors(value.endAnchors);
  if (value.cutOut === true) item.cutOut = true;
  if (value.card !== undefined && value.card !== null) item.card = checkCardId(value.card);
  // Only an open item with no card can be "rejected in the review card".
  if (value.cardRejected === true && item.status !== 'done' && !item.card) item.cardRejected = true;
  return item;
}

/** A review card's (proposal's) id. */
export function checkCardId(value: unknown): string {
  if (typeof value !== 'string' || !/^[A-Za-z0-9_-]{1,80}$/.test(value)) refuse('The review card id is not valid.');
  return value;
}

const CARD_OUTCOMES = ['applied', 'rejected', 'reopened', 'gone'] as const;

/** The editor's request to bring items in line with the edit. */
export function checkSyncChanges(value: unknown): StudioFeedbackSyncChange[] {
  if (!Array.isArray(value)) refuse('The feedback changes are missing.');
  if (value.length > FEEDBACK_LIMITS.items) refuse('There are too many feedback changes.');
  return value.map((raw): StudioFeedbackSyncChange => {
    if (!isRecord(raw)) refuse('A feedback change is not valid.');
    const change: StudioFeedbackSyncChange = { id: checkItemId(raw.id) };
    if (raw.place !== undefined) {
      if (!isRecord(raw.place) || typeof raw.place.cutOut !== 'boolean') refuse('A feedback change has no valid place.');
      const time = checkTime(raw.place.time);
      const end = raw.place.end === null ? null : checkTime(raw.place.end, 'end time');
      change.place = { time, end: end !== null && end > time ? end : null, cutOut: raw.place.cutOut };
    }
    if (raw.card !== undefined) {
      if (typeof raw.card !== 'string' || !(CARD_OUTCOMES as readonly string[]).includes(raw.card)) {
        refuse('A feedback change names an unknown review card outcome.');
      }
      change.card = raw.card as StudioFeedbackSyncChange['card'];
    }
    return change;
  });
}

export function checkRect(value: unknown): { x: number; y: number; width: number; height: number } {
  if (!isRecord(value)) refuse('The capture area is missing.');
  const { x, y, width, height } = value;
  const side = FEEDBACK_LIMITS.captureSide;
  if (!finite(x, 0, side) || !finite(y, 0, side) || !finite(width, 8, side) || !finite(height, 8, side)) {
    refuse('The capture area is not valid.');
  }
  return { x: Math.round(x), y: Math.round(y), width: Math.round(width), height: Math.round(height) };
}
