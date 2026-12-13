import { useEffect, type RefObject } from 'react';

/**
 * Closes a small floating panel on Escape or on a press outside `rootRef`
 * (and outside `opener`, the button that toggles it, when that is elsewhere).
 * Escape is kept from everything else (it would also clear the timeline's
 * selection). `onClose` learns which one it was.
 */
export function useDismiss(
  active: boolean,
  rootRef: RefObject<HTMLElement | null>,
  onClose: (how: 'escape' | 'outside') => void,
  opener?: HTMLElement,
): void {
  useEffect(() => {
    if (!active) return;
    const onPointerDown = (event: PointerEvent) => {
      const target = event.target as Node;
      if (!rootRef.current?.contains(target) && !opener?.contains(target)) onClose('outside');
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
  }, [active, rootRef, onClose, opener]);
}
