import type { ReactNode } from 'react';
import { localReferenceHint } from '../services/local-reference-hint';
import { LOOK } from './prism-look';

interface LocalReferenceGuardProps {
  /** The active image provider's id (`'local'` = the on-device models). */
  activeProvider: string | null | undefined;
  /** How many reference images are switched on right now. */
  activeReferenceCount: number;
  /** The reference picker. */
  children: ReactNode;
}

/**
 * Wraps the reference picker. With the Local provider active and a reference
 * on, the picker is dimmed and a short hint says why (main refuses such a
 * run). The picker stays clickable so the references can be turned off, and
 * the wrapper's shape never changes, so the picker is not remounted.
 */
export function LocalReferenceGuard({
  activeProvider,
  activeReferenceCount,
  children,
}: LocalReferenceGuardProps) {
  const { hint, greyed } = localReferenceHint(activeProvider === 'local', activeReferenceCount);
  return (
    <div data-local-reference-greyed={greyed ? 'true' : 'false'}>
      <div className={`transition-opacity ${greyed ? 'opacity-50' : ''}`}>{children}</div>
      {hint !== null && (
        <p
          role="note"
          data-local-reference-hint
          className={`mt-2 px-2 py-1.5 text-[10px] leading-snug text-accent-amber ${LOOK.noteWarn}`}
        >
          {hint}
        </p>
      )}
    </div>
  );
}
