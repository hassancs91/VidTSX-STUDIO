// An answer that waits in a review card: done only when the card is applied,
// open again when the apply is undone, left open when the card is rejected.
import { describe, expect, it } from 'vitest';
import type { StudioFeedbackItem } from '@shared/types/studio-feedback';
import type { StudioProposal, StudioProposalItem } from '../types';
import { feedbackCardChanges, feedbackReplyLabel, waitsInCard } from './feedback-card';

const item = (over: Partial<StudioFeedbackItem>): StudioFeedbackItem => ({
  id: 1, time: 0, frame: 0, text: '', status: 'open', createdAt: '', updatedAt: '', card: 'p1', ...over,
});
const part = (over: Partial<StudioProposalItem>): StudioProposalItem => ({ id: 'c', status: 'accepted', ...over });
const card = (status: StudioProposal['status'], items: StudioProposalItem[] = [part({})]): StudioProposal => ({
  id: 'p1', kind: 'cut-plan', status, createdAt: '', items,
});

describe('feedbackReplyLabel', () => {
  it('names the state the reply stands in', () => {
    expect(feedbackReplyLabel(item({ status: 'done', reply: 'Cut 2–4 s' }))).toBe('Done');
    expect(feedbackReplyLabel(item({ reply: 'Cut 2–4 s' }))).toBe('Waits for you to apply the review card');
    expect(feedbackReplyLabel(item({ card: undefined, cardRejected: true, reply: 'Cut 2–4 s' }))).toBe('You rejected this in the review card');
    expect(feedbackReplyLabel(item({ card: undefined, reply: 'Could not find the logo' }))).toBe('Reply');
  });

  it('shows nothing for an open item nobody answered', () => {
    expect(feedbackReplyLabel(item({ card: undefined }))).toBeNull();
  });
});

describe('feedbackCardChanges', () => {
  it('leaves an item open while its card waits for the user', () => {
    expect(feedbackCardChanges([item({})], [card('proposed')])).toEqual([]);
    expect(waitsInCard(item({}))).toBe(true);
  });

  it('closes the item when the card is applied, once', () => {
    expect(feedbackCardChanges([item({})], [card('applied')])).toEqual([{ id: 1, card: 'applied' }]);
    expect(feedbackCardChanges([item({ status: 'done' })], [card('applied')])).toEqual([]);
    expect(waitsInCard(item({ status: 'done' }))).toBe(false);
  });

  it('leaves the item open when the card is rejected', () => {
    expect(feedbackCardChanges([item({})], [card('rejected')])).toEqual([{ id: 1, card: 'rejected' }]);
  });

  it('opens the item again when the apply is undone', () => {
    expect(feedbackCardChanges([item({ status: 'done' })], [card('proposed')])).toEqual([{ id: 1, card: 'reopened' }]);
  });

  it('goes by the part of the card that answers the item when the card names it', () => {
    const parts = [part({ id: 'c1', feedbackIds: [1], status: 'rejected' }), part({ id: 'c2', feedbackIds: [2] })];
    const items = [item({ id: 1 }), item({ id: 2 })];
    expect(feedbackCardChanges(items, [card('partial', parts)])).toEqual([
      { id: 1, card: 'rejected' },
      { id: 2, card: 'applied' },
    ]);
  });

  it('forgets a card that is no longer in the project, and ignores items that wait for none', () => {
    expect(feedbackCardChanges([item({}), item({ id: 2, card: undefined })], [])).toEqual([{ id: 1, card: 'gone' }]);
  });
});
