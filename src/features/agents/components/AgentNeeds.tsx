// What an agent needs set up, and whether it is (RFA-2). The card shows the
// short form; the workspace header adds where to set a missing one up.

import { AlertTriangle, Check } from 'lucide-react';
import type { AgentNeedStatus } from '@shared/types/agents';
import { needLabel, unmetNeedsSentence } from '../services/manifest-summary';

interface Props {
  needs: AgentNeedStatus[] | undefined;
  /** Header form: one line, with "Add one in AI → Providers" when something is missing. */
  variant: 'card' | 'header';
}

export function AgentNeeds({ needs, variant }: Props) {
  if (!needs || needs.length === 0) return null;
  const missing = unmetNeedsSentence(needs);

  if (variant === 'header') {
    if (!missing) return null;
    return (
      <span
        className="flex items-center gap-1 min-w-0 text-[11px] text-accent-amber"
        data-agent-needs={needs.filter((n) => !n.met).map((n) => n.need).join(',')}
      >
        <AlertTriangle size={11} strokeWidth={1.75} className="shrink-0" />
        <span className="truncate">{missing}</span>
      </span>
    );
  }

  return (
    <div
      className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5 mt-1 text-[9px]"
      data-agent-needs={needs.map((n) => `${n.need}:${n.met ? 'ok' : 'missing'}`).join(',')}
      title={missing ?? 'Everything this agent needs is set up.'}
    >
      <span className="text-text-dim">Needs</span>
      {needs.map((n) => (
        <span
          key={n.need}
          className={`flex items-center gap-0.5 ${n.met ? 'text-text-muted' : 'text-accent-amber'}`}
        >
          {n.met ? (
            <Check size={9} strokeWidth={2} />
          ) : (
            <AlertTriangle size={9} strokeWidth={2} />
          )}
          {needLabel(n.need)}
          {n.met ? null : ' (not set up)'}
        </span>
      ))}
    </div>
  );
}
