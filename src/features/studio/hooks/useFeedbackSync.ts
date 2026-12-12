import { useEffect, useRef } from 'react';
import type { StudioFeedbackItem, StudioFeedbackSyncChange } from '@shared/types/studio-feedback';
import { feedbackCardChanges } from '../services/feedback-card';
import { feedbackMoves } from '../services/feedback-follow';
import type { StudioProposal, StudioTimeline } from '../types';

/** Long enough for an edit's own renders to land, short enough to feel live. */
const SETTLE_MS = 150;

interface Options {
  /** False until the feedback list and the timeline are of the same, open project. */
  ready: boolean;
  items: readonly StudioFeedbackItem[];
  /** The edit itself, never a review's preview of a result. */
  timeline: StudioTimeline;
  proposals: readonly StudioProposal[];
  fps: number;
  sync: (changes: StudioFeedbackSyncChange[]) => Promise<boolean>;
}

/**
 * Keeps the feedback in line with the edit: after every change to the
 * timeline (an edit, an undo, a change loaded from outside) the items move to
 * where their moments are now, and an item whose answer waited in a review
 * card is closed when that card is applied.
 */
export function useFeedbackSync({ ready, items, timeline, proposals, fps, sync }: Options): void {
  const live = useRef({ ready, items, timeline, proposals, fps, sync });
  live.current = { ready, items, timeline, proposals, fps, sync };
  /** The last request sent: one that was refused is not sent again as it is. */
  const lastSent = useRef('');

  useEffect(() => {
    if (!ready) return;
    const timer = setTimeout(() => {
      const now = live.current;
      if (!now.ready) return;
      const changes = [...feedbackMoves(now.items, now.timeline, now.fps), ...feedbackCardChanges(now.items, now.proposals)];
      const signature = changes.length > 0 ? JSON.stringify(changes) : '';
      if (signature === lastSent.current) return;
      lastSent.current = signature;
      if (changes.length > 0) void now.sync(changes);
    }, SETTLE_MS);
    return () => clearTimeout(timer);
  }, [ready, items, timeline, proposals, fps]);
}
