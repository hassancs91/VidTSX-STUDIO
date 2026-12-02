import { describe, it, expect } from 'vitest';
import type { StudioProposal } from '../types';
import { reviewCardText } from './agent-review-card';

function proposal(over: Partial<StudioProposal>): StudioProposal {
  return {
    id: 'p1',
    kind: 'cut-plan',
    status: 'proposed',
    createdAt: '2026-12-02T00:00:00.000Z',
    items: [
      { id: 'a', status: 'accepted' },
      { id: 'b', status: 'rejected' },
    ],
    ...over,
  } as StudioProposal;
}

describe('reviewCardText', () => {
  it('names an open cut plan and counts only the accepted cuts on Apply', () => {
    expect(reviewCardText(proposal({}))).toEqual({
      title: 'Cuts to review — 2 cuts',
      applyLabel: 'Apply 1 cut',
      outcome: null,
    });
  });

  it('words a shot plan and an insert plan', () => {
    expect(reviewCardText(proposal({ kind: 'shot-plan' })).applyLabel).toBe('Place 1 shot');
    expect(reviewCardText(proposal({ kind: 'shot-plan' })).title).toBe('Shots to place — 2 shots');
    expect(reviewCardText(proposal({ kind: 'insert-plan' })).applyLabel).toBe('Place it');
  });

  it('shows the outcome instead of buttons once closed', () => {
    expect(reviewCardText(proposal({ status: 'applied' }))).toMatchObject({ applyLabel: null, outcome: 'Applied' });
    expect(reviewCardText(proposal({ status: 'rejected' })).outcome).toBe('Rejected');
    expect(reviewCardText(proposal({ status: 'partial' })).outcome).toBe('Applied in part');
  });
});
