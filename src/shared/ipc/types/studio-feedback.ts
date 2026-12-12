// Studio — feedback on the live preview (content-creator gap 33): timed notes
// and drawings in `<project>/feedback/`. Every answer carries the whole
// document as it now is on disk, so the editor also sees what an outside
// editor wrote (a reply, a done mark).

import type {
  StudioFeedbackDoc,
  StudioFeedbackFormat,
  StudioFeedbackItemPatch,
  StudioFeedbackSyncChange,
} from '../../types/studio-feedback';

export interface StudioFeedbackResponse {
  success: boolean;
  doc?: StudioFeedbackDoc;
  /** The item a save created or changed. */
  id?: number;
  /** A plain sentence for the user. */
  error?: string;
}

export interface StudioFeedbackLoadRequest {
  projectId: string;
  format: StudioFeedbackFormat;
}

export interface StudioFeedbackSaveRequest extends StudioFeedbackLoadRequest {
  item: StudioFeedbackItemPatch;
}

export interface StudioFeedbackDeleteRequest extends StudioFeedbackLoadRequest {
  id: number;
}

/** Picture the given part of the window (the preview frame with the ink on
 *  it) and keep it as the item's PNG. The rectangle is in CSS pixels. */
export interface StudioFeedbackCaptureRequest extends StudioFeedbackLoadRequest {
  id: number;
  rect: { x: number; y: number; width: number; height: number };
}

/** Bring items in line with the edit: new places on the timeline, and what
 *  became of the review cards their answers waited in. */
export interface StudioFeedbackSyncRequest extends StudioFeedbackLoadRequest {
  changes: StudioFeedbackSyncChange[];
}
