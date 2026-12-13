import { useEffect, type RefObject } from 'react';

/**
 * Closes a small floating panel on Escape or on a press outside `rootRef`.
 * Escape is kept from everything else (it would also clear the timeline's
 * selection). `onClose` learns which one it was.
 */
export function useDismiss(active: boolean, rootRef: RefObject<HTMLElement | null>, onClose: (how: 'escape' | 'outside') => void): void {
  useEffect(() => {
    if (!active) return;
    const onPointerDown = (event: PointerEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) onClose('outside');
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      event.stopPropagation();
      onClose('escape');
    };
    window.addEventListener('pointerdown', onPointerDown, true);
    window.addEventListener('keydown', onKeyDown, true);
    return () => {
      window.removeEventListener('pointerdown', onPointerDown, true);
      window.removeEventListener('keydown', onKeyDown, true);
    };
  }, [active, rootRef, onClose]);
}
