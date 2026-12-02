// A proposal answered inside the Assistant chat (1.5 sitting): the same
// Apply / Reject the Inspector's review section offers, on the row of the
// turn that made it. "Details" opens the full review (per-item vetoes,
// preview) in the Inspector.

import { Check, Clapperboard, Scissors, X } from 'lucide-react';
import { Button } from '@shared/components';
import type { StudioProposal } from '../types';
import { acceptedCount, reviewCardText } from '../services/agent-review-card';

interface Props {
  proposal: StudioProposal;
  onApply: () => void;
  onReject: () => void;
  onDetails: () => void;
}

export function AgentReviewCard({ proposal, onApply, onReject, onDetails }: Props) {
  const text = reviewCardText(proposal);
  const Icon = proposal.kind === 'cut-plan' ? Scissors : Clapperboard;
  return (
    <div
      className="rounded-[9px] bg-accent-blue/[0.08] px-2 py-1.5 space-y-1.5"
      data-agent-review-card={proposal.kind}
      data-proposal-status={proposal.status}
    >
      <div className="flex items-center gap-1.5 text-[10px] text-accent-blue">
        <Icon size={11} strokeWidth={1.75} className="shrink-0" />
        <span className="font-medium">{text.title}</span>
      </div>
      {proposal.agentNote ? (
        <div className="text-[10px] text-text-muted leading-snug">{proposal.agentNote}</div>
      ) : null}
      {text.outcome ? (
        <div className="flex items-center gap-1 text-[10px] text-text-muted">
          {proposal.status === 'rejected' ? <X size={10} strokeWidth={2} /> : <Check size={10} strokeWidth={2} />}
          {text.outcome}
        </div>
      ) : (
        <div className="flex items-center gap-1.5">
          {acceptedCount(proposal) === 0 ? (
            // Nothing ticked (e.g. a suggestion that arrives unticked): ticking
            // happens in the full review, so the main button goes there.
            <Button variant="primary" size="sm" onClick={onDetails}>
              {proposal.kind === 'cut-plan' ? 'Choose cuts…' : 'Choose…'}
            </Button>
          ) : (
            <Button variant="primary" size="sm" onClick={onApply}>
              {text.applyLabel}
            </Button>
          )}
          <Button variant="secondary" size="sm" onClick={onReject}>
            Reject
          </Button>
          <button
            type="button"
            onClick={onDetails}
            className="ml-auto text-[10px] text-text-muted hover:text-text-primary underline-offset-2 hover:underline"
          >
            Details
          </button>
        </div>
      )}
    </div>
  );
}
