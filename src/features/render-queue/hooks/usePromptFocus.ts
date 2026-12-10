import { useCallback, useEffect, useRef, type FocusEvent, type RefObject } from 'react';

/** Keeps keyboard focus in the approval prompt when the ask the user is on
 *  goes away (T134): its Approve / Don't run turn disabled, which would drop
 *  focus to the page, so focus moves to "Show the next" instead. Focus the
 *  user moved elsewhere on purpose is left alone. */
export function usePromptFocus(boxRef: RefObject<HTMLElement | null>, gone: boolean) {
  const inside = useRef(false);
  const onFocus = useCallback(() => {
    inside.current = true;
  }, []);
  const onBlur = useCallback(
    (e: FocusEvent<HTMLElement>) => {
      const to = e.relatedTarget as Node | null;
      if (to && boxRef.current?.contains(to)) return;
      // Focus lost to nothing because the focused button just turned disabled: still "in the prompt".
      const from = e.target as HTMLButtonElement;
      if (!to && from.disabled) return;
      inside.current = false;
    },
    [boxRef],
  );
  useEffect(() => {
    if (!gone || !inside.current) return;
    const box = boxRef.current;
    const active = document.activeElement as HTMLButtonElement | null;
    if (!box || (active && box.contains(active) && !active.disabled)) return;
    const target =
      box.querySelector<HTMLButtonElement>('[data-command-show-next]:not(:disabled)') ??
      box.querySelector<HTMLButtonElement>('[data-command-later]:not(:disabled)');
    target?.focus();
  }, [gone, boxRef]);
  return { onFocus, onBlur };
}
