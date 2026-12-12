// What one feedback item becomes when the edit moves under it or the review
// card its answer waits in is applied, rejected, undone or gone. Pure.

import type { StudioFeedbackItem, StudioFeedbackSyncChange } from '../../../shared/types/studio-feedback';

/** The item at its moment's new place on the timeline. */
export function placeItem(item: StudioFeedbackItem, place: NonNullable<StudioFeedbackSyncChange['place']>, fps: number): StudioFeedbackItem {
  const next: StudioFeedbackItem = { ...item, time: place.time, frame: Math.round(place.time * fps) };
  if (place.end === null) delete next.end;
  else next.end = place.end;
  if (place.cutOut) next.cutOut = true;
  else delete next.cutOut;
  return next;
}

/** The item after its review card's outcome. The reply is never touched: it
 *  says what was changed, and the state lives in `status`, `card` and
 *  `cardRejected`. */
export function settleCard(item: StudioFeedbackItem, outcome: NonNullable<StudioFeedbackSyncChange['card']>): StudioFeedbackItem {
  if (!item.card) return item;
  const next: StudioFeedbackItem = { ...item };
  if (outcome === 'applied') next.status = 'done';
  if (outcome === 'reopened') next.status = 'open';
  if (outcome === 'rejected') {
    next.status = 'open';
    delete next.card;
    next.cardRejected = true;
  }
  if (outcome === 'gone') delete next.card;
  return next;
}
