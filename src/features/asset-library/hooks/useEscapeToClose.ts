import { useEffect, useRef } from 'react';
import { escapeCloses } from '../services/escape-close';

/**
 * Escape closes a feature dialog (X44), through the same document listener
 * the shared Modal uses. Pass "enabled = false" while a layer above the dialog
 * is open, so that one Escape closes only the top layer.
 */
export function useEscapeToClose(onClose: () => void, enabled = true): void {
  const close = useRef(onClose);
  close.current = onClose;

  useEffect(() => {
    if (!enabled) return undefined;
    const onKeyDown = (event: KeyboardEvent) => {
      if (!escapeCloses(event, enabled)) return;
      // Handled: a listener that checks the flag leaves this key alone.
      event.preventDefault();
      close.current();
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [enabled]);
}
