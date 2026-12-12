// An answer that waits in a review card: the feedback item is done only when
// the card is applied. This reads each such item against the card as it
// stands (applied, rejected, open again after an undo, or gone). Pure.

import type { StudioFeedbackCardOutcome, StudioFeedbackItem, StudioFeedbackSyncChange } from '@shared/types/studio-feedback';
import type { StudioProposal } from '../types';

function outcomeOf(item: StudioFeedbackItem, card: StudioProposal | undefined): StudioFeedbackCardOutcome | null {
  if (!card) return 'gone';
  if (card.status === 'proposed') return item.status === 'done' ? 'reopened' : null;
  if (card.status === 'rejected') return 'rejected';
  // Applied, whole or in part. When the card says which of its parts answer
  // this item, one of them must have been applied; unticked, it was rejected.
  const mine = card.items.filter((part) => part.feedbackIds?.includes(item.id));
  if (mine.length > 0 && !mine.some((part) => part.status === 'accepted')) return 'rejected';
  return item.status === 'done' ? null : 'applied';
}

/** What to write for the items whose answer waits in a review card. */
export function feedbackCardChanges(items: readonly StudioFeedbackItem[], proposals: readonly StudioProposal[]): StudioFeedbackSyncChange[] {
  const changes: StudioFeedbackSyncChange[] = [];
  for (const item of items) {
    if (!item.card) continue;
    const card = outcomeOf(item, proposals.find((p) => p.id === item.card));
    if (card) changes.push({ id: item.id, card });
  }
  return changes;
}

/** What the Feedback tab writes before an item's reply: the app shows the
 *  state, the reply says only what changed. Null: nothing to show. */
export function feedbackReplyLabel(item: StudioFeedbackItem): string | null {
  if (item.status === 'done') return 'Done';
  if (waitsInCard(item)) return 'Waits for you to apply the review card';
  if (item.cardRejected) return 'You rejected this in the review card';
  return item.reply ? 'Reply' : null;
}

/** True while the item's answer waits for the user to apply a review card. */
export function waitsInCard(item: StudioFeedbackItem): boolean {
  return item.card !== undefined && item.status !== 'done';
}
