import { describe, expect, it } from 'vitest';
import { escapeCloses, type EscapeKeyEvent } from './escape-close';

const press = (over: Partial<EscapeKeyEvent> = {}): EscapeKeyEvent => ({
  key: 'Escape',
  defaultPrevented: false,
  ...over,
});

describe('escapeCloses', () => {
  it('closes on Escape', () => {
    expect(escapeCloses(press())).toBe(true);
    expect(escapeCloses(press({ isComposing: false }), true)).toBe(true);
  });

  it('leaves every other key alone', () => {
    for (const key of ['Enter', 'Esc', 'e', ' ', 'Tab', 'Backspace']) {
      expect(escapeCloses(press({ key }))).toBe(false);
    }
  });

  it('leaves an Escape an inner control already handled', () => {
    expect(escapeCloses(press({ defaultPrevented: true }))).toBe(false);
  });

  it('leaves an Escape pressed while an input method is composing', () => {
    expect(escapeCloses(press({ isComposing: true }))).toBe(false);
  });

  it('does nothing while a layer above the dialog is open (not enabled)', () => {
    expect(escapeCloses(press(), false)).toBe(false);
  });
});
