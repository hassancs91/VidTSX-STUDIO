import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('react', async (importOriginal) => ({
  ...(await importOriginal<Record<string, unknown>>()),
  ...(await import('./hook-test-runtime')).fakeReact,
}));

const { useFeedbackVisibility } = await import('./useFeedbackVisibility');
const { renderHookOnce } = await import('./hook-test-runtime');

const KEY = 'studio.preview.feedback';
let stored: Map<string, string>;

beforeEach(() => {
  stored = new Map();
  vi.stubGlobal('window', {
    localStorage: {
      getItem: (k: string) => stored.get(k) ?? null,
      setItem: (k: string, v: string) => void stored.set(k, v),
    },
  });
});
afterEach(() => vi.unstubAllGlobals());

describe('useFeedbackVisibility', () => {
  it('shows feedback until it is turned off, and remembers the choice', () => {
    const view = renderHookOnce(() => useFeedbackVisibility(false));
    expect(view.result.shown).toBe(true);
    view.result.toggle();
    expect(view.rerender().shown).toBe(false);
    expect(stored.get(KEY)).toBe('hidden');
    expect(renderHookOnce(() => useFeedbackVisibility(false)).result.shown).toBe(false);
  });

  it('turns back on when a drawing starts', () => {
    stored.set(KEY, 'hidden');
    const view = renderHookOnce(() => useFeedbackVisibility(true));
    expect(view.rerender().shown).toBe(true);
    expect(stored.get(KEY)).toBe('shown');
  });

  it('reads a bad stored value as shown', () => {
    stored.set(KEY, 'maybe');
    expect(renderHookOnce(() => useFeedbackVisibility(false)).result.shown).toBe(true);
  });
});
