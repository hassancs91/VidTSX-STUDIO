import type { FitResult } from '@shared/model-library/fit';
import { fitBadgeView } from '../services/model-row-labels';

/**
 * The visible "can't run on this computer" line of a model row (T81): a hard
 * floor's refusal names what the machine lacks as text, so keyboard, touch and
 * screen-reader users get it too. Renders nothing for a machine that meets the floor.
 */
export function FitRefusalNote({ fit }: { fit?: FitResult }) {
  const detail = fitBadgeView(fit)?.detail;
  if (!detail) return null;
  return (
    <p data-fit-refusal role="note" className="mt-0.5 text-[10px] leading-snug text-accent-red break-words">
      {detail}
    </p>
  );
}
