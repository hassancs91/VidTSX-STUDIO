// The review card inside the Assistant chat (1.5 sitting, Hasan 2026-12-02):
// a proposal the assistant made is answered where the user is reading, not
// only in the Inspector tab. Pure wording — the card renders it, the reducer
// actions (`proposal-apply` / `proposal-reject`) stay the only apply path.

import type { StudioProposal } from '../types';

export interface ReviewCardText {
  /** What the proposal is, e.g. "Auto Cut — 1 cut". */
  title: string;
  /** The Apply button, e.g. "Apply 1 cut", "Place 3 shots". Null once closed. */
  applyLabel: string | null;
  /** Shown instead of the buttons once the proposal is closed. */
  outcome: string | null;
}

function plural(n: number, word: string): string {
  return `${n} ${word}${n === 1 ? '' : 's'}`;
}

export function acceptedCount(proposal: StudioProposal): number {
  return proposal.items.filter((i) => i.status === 'accepted').length;
}

export function reviewCardText(proposal: StudioProposal): ReviewCardText {
  const total = proposal.items.length;
  const accepted = acceptedCount(proposal);
  const title =
    proposal.kind === 'shot-plan'
      ? `Shots to place — ${plural(total, 'shot')}`
      : proposal.kind === 'insert-plan'
        ? 'A clip to place'
        : `Cuts to review — ${plural(total, 'cut')}`;
  if (proposal.status !== 'proposed') {
    const outcome =
      proposal.status === 'rejected' ? 'Rejected' : proposal.status === 'partial' ? 'Applied in part' : 'Applied';
    return { title, applyLabel: null, outcome };
  }
  const applyLabel =
    proposal.kind === 'shot-plan'
      ? `Place ${plural(accepted, 'shot')}`
      : proposal.kind === 'insert-plan'
        ? 'Place it'
        : `Apply ${plural(accepted, 'cut')}`;
  return { title, applyLabel, outcome: null };
}
