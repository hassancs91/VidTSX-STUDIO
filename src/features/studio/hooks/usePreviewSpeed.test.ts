import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('react', async (importOriginal) => ({
  ...(await importOriginal<Record<string, unknown>>()),
  ...(await import('./hook-test-runtime')).fakeReact,
}));

const { usePreviewSpeed } = await import('./usePreviewSpeed');
const { renderHookOnce } = await import('./hook-test-runtime');

const KEY = 'studio.preview.speed';
let stored: Map<string, string>;

beforeEach(() => {
  stored = new Map();
  vi.stubGlobal('window', {
    localStorage: { getItem: (k: string) => stored.get(k) ?? null, setItem: (k: string, v: string) => void stored.set(k, v) },
  });
});
afterEach(() => vi.unstubAllGlobals());

describe('usePreviewSpeed', () => {
  it('restores a stored speed, steps from it and remembers the result', () => {
    stored.set(KEY, '1.15');
    const view = renderHookOnce(usePreviewSpeed);
    expect(view.result.speed).toBe(1.15);
    view.result.step(1);
    expect(view.rerender().speed).toBe(1.2);
    expect(stored.get(KEY)).toBe('1.2');
  });

  it.each(['abc', '9'])('starts at 1× when the stored value is %s', (bad) => {
    stored.set(KEY, bad);
    expect(renderHookOnce(usePreviewSpeed).result.speed).toBe(1);
  });

  it('works with storage blocked, only without remembering', () => {
    vi.stubGlobal('window', {
      get localStorage(): Storage {
        throw new Error('blocked');
      },
    });
    const view = renderHookOnce(usePreviewSpeed);
    expect(view.result.speed).toBe(1);
    view.result.setSpeed(1.5);
    expect(view.rerender().speed).toBe(1.5);
  });
});
