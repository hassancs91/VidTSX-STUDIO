import { expect, it, vi } from 'vitest';
import type { StudioProjectSummary } from '@shared/ipc/types';

vi.mock('react', async (importOriginal) => ({
  ...(await importOriginal<Record<string, unknown>>()),
  ...(await import('./hook-test-runtime')).fakeReact,
}));

const { useProjectFilter } = await import('./useProjectFilter');
const { renderHookOnce } = await import('./hook-test-runtime');

const project = (id: string, tags: string[]): StudioProjectSummary => ({
  id, name: id, width: 1920, height: 1080, fps: 30, createdAt: '', updatedAt: id, assetCount: 0, folderPath: '', tags,
});
const projects = [project('a', ['promo']), project('b', []), project('c', ['promo'])];

it('narrows and sorts the list, is kept for the next mount, and clears back to everything', () => {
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
