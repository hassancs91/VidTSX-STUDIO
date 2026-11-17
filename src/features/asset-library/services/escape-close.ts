/** The part of a keydown event the rule reads. */
export interface EscapeKeyEvent {
  key: string;
  defaultPrevented: boolean;
  isComposing?: boolean;
}

/**
 * X44: does this keydown close a feature dialog? The shared Modal's rule
 * (Escape closes), with two guards for a dialog that holds a form: an event
 * an inner control already handled is left alone, and so is a key pressed
 * while an input method is composing. "enabled" is false while a layer above
 * the dialog is open, so that one Escape closes only the top layer.
 */
export function escapeCloses(event: EscapeKeyEvent, enabled = true): boolean {
  if (!enabled || event.key !== 'Escape') return false;
  return !event.defaultPrevented && event.isComposing !== true;
}
