import { StatusBadge } from '@shared/components';
import type { FitResult } from '@shared/model-library/fit';
import { fitBadgeView } from '../services/model-row-labels';

/**
 * At-a-glance VRAM/RAM fit badge for a model row. The full, actionable reason
 * (e.g. "Too big for 6 GB VRAM — will offload to CPU/RAM") is the tooltip.
 * Label, tone and tooltip come from `fitBadgeView`; an unknown fit renders
 * nothing (no scary warning).
 */
export function FitBadge({ fit }: { fit?: FitResult }) {
  const view = fitBadgeView(fit);
  if (!view) return null;

  return (
    <StatusBadge tone={view.tone} title={view.title}>
      {view.label}
    </StatusBadge>
  );
}
