import { expect, it, vi } from 'vitest';
import type { StudioProjectSummary } from '@shared/ipc/types';

vi.mock('react', async (importOriginal) => ({
  ...(await importOriginal<Record<string, unknown>>()),
  ...(await import('./hook-test-runtime')).fakeReact,
}));

const { HIDE_DONE_STORAGE_KEY, resetProjectFilterSession, useProjectFilter } = await import('./useProjectFilter');
const { renderHookOnce } = await import('./hook-test-runtime');

const project = (id: string, tags: string[], doneAt?: string): StudioProjectSummary => ({
  id, name: id, width: 1920, height: 1080, fps: 30, createdAt: '', updatedAt: id, assetCount: 0, folderPath: '', tags, ...(doneAt ? { doneAt } : {}),
});
const projects = [project('a', ['promo'], '2026-12-12T10:00:00.000Z'), project('b', []), project('c', ['promo'])];

it('narrows and sorts the list, is kept for the next mount, and clears back to everything', () => {
  resetProjectFilterSession();
  const first = renderHookOnce(() => useProjectFilter(projects));
  expect(first.result.shown.map((p) => p.id)).toEqual(['c', 'b', 'a']);
  first.result.setQuery({ tags: ['promo'] });
  first.result.setSort('name');
  expect(first.rerender().shown.map((p) => p.id)).toEqual(['a', 'c']);

  const second = renderHookOnce(() => useProjectFilter(projects));
  expect(second.result.filtering).toBe(true);
  expect(second.result.shown.map((p) => p.id)).toEqual(['a', 'c']);

  second.result.setQuery({ text: 'nothing has this' });
  expect(second.rerender().shown).toEqual([]);
  second.result.clear();
  expect(second.rerender()).toMatchObject({ filtering: false, sort: 'name' });
  expect(second.rerender().shown).toHaveLength(3);
});

it('remembers Hide done across restarts in localStorage while keeping other filters per session', () => {
  const store = new Map<string, string>();
  vi.stubGlobal('localStorage', {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => void store.set(k, v),
    removeItem: (k: string) => void store.delete(k),
  });
  try {
    resetProjectFilterSession();
    const first = renderHookOnce(() => useProjectFilter(projects));
    first.result.setQuery({ hideDone: true, text: 'promo' });
    expect(store.get(HIDE_DONE_STORAGE_KEY)).toBe('true');
    expect(first.rerender().shown.map((p) => p.id)).toEqual(['c']);

    // Simulate app restart: session cleared, localStorage survives.
    resetProjectFilterSession();
    const restarted = renderHookOnce(() => useProjectFilter(projects));
    expect(restarted.result.query.hideDone).toBe(true);
    expect(restarted.result.query.text).toBe('');
    expect(restarted.result.filtering).toBe(true);
    expect(restarted.result.shown.map((p) => p.id)).toEqual(['c', 'b']);

    // Clear filters turns Hide done off in storage too.
    restarted.result.clear();
    expect(store.has(HIDE_DONE_STORAGE_KEY)).toBe(false);
    expect(restarted.rerender().shown).toHaveLength(3);
  } finally {
    vi.unstubAllGlobals();
    resetProjectFilterSession();
  }
});
