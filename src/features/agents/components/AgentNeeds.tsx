// What an agent needs set up, and whether it is (RFA-2). The card shows the
// short form; the workspace header adds where to set a missing one up.

import { AlertTriangle, Check } from 'lucide-react';
import type { AgentNeedStatus } from '@shared/types/agents';
import { needsCardLines, unmetNeedsSentence } from '../services/manifest-summary';

interface Props {
  needs: AgentNeedStatus[] | undefined;
  /** Header form: one line naming what is missing and where to add it. */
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

  const lines = needsCardLines(needs);
  if (!lines) return null;
  return (
    <div
      className="mt-1 text-[9px] leading-[12px]"
      data-agent-needs={needs.map((n) => `${n.need}:${n.met ? 'ok' : 'missing'}`).join(',')}
      title={missing ?? 'Everything this agent needs is set up.'}
    >
      <div className={`flex items-center gap-1 ${lines.missing ? 'text-text-dim' : 'text-text-muted'}`}>
        {/* An icon-wide slot either way, so both lines start at the same edge. */}
        {lines.missing ? (
          <span className="w-[9px] shrink-0" />
        ) : (
          <Check size={9} strokeWidth={2} className="shrink-0" />
        )}
        <span className="truncate">{lines.needs}</span>
      </div>
      {lines.missing ? (
        <div className="flex items-center gap-1 text-accent-amber">
          <AlertTriangle size={9} strokeWidth={2} className="shrink-0" />
          <span className="truncate">{lines.missing}</span>
        </div>
      ) : null}
    </div>
  );
}
