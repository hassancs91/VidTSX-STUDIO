import { describe, expect, it } from 'vitest';
import type { StudioProjectSummary } from '@shared/ipc/types';
import { EMPTY_QUERY, collectTags, filterProjects, isFiltering, libraryOptions, sortProjects, type ProjectQuery } from './project-filter';

const project = (id: string, over: Partial<StudioProjectSummary> = {}): StudioProjectSummary => ({
  id, name: id, width: 1920, height: 1080, fps: 30, createdAt: '2026-01-01T00:00:00.000Z', updatedAt: '2026-01-01T00:00:00.000Z',
  assetCount: 0, folderPath: '', tags: [], ...over,
});

const PROJECTS = [
  project('a', { name: 'Race condition short', width: 1080, height: 1920, tags: ['Promo', 'Client A'], brandId: 'acme', presetId: 'shorts', updatedAt: '2026-03-01', createdAt: '2026-01-03', doneAt: '2026-12-12T10:00:00.000Z' }),
  project('b', { name: 'Episode 10', tags: ['promo'], brandId: 'acme', updatedAt: '2026-03-03', createdAt: '2026-01-01' }),
  project('c', { name: 'episode 2', width: 1080, height: 1080, presetId: 'gone', updatedAt: '2026-03-02', createdAt: '2026-01-02' }),
];
const find = (query: Partial<ProjectQuery>) => filterProjects(PROJECTS, { ...EMPTY_QUERY, ...query }).map((p) => p.id);

describe('filterProjects', () => {
  it('with nothing asked, keeps every project', () => {
    expect(find({})).toEqual(['a', 'b', 'c']);
    expect(isFiltering(EMPTY_QUERY)).toBe(false);
    expect(isFiltering({ ...EMPTY_QUERY, text: '  ' })).toBe(false);
    expect(isFiltering({ ...EMPTY_QUERY, brandId: null })).toBe(true);
  });

  it('searches the name and the tags, any case, and wants every word', () => {
    expect(find({ text: 'EPISODE' })).toEqual(['b', 'c']);
    expect(find({ text: 'promo' })).toEqual(['a', 'b']);
    expect(find({ text: ' client  race ' })).toEqual(['a']);
    expect(find({ text: 'episode client' })).toEqual([]);
  });

  it('wants all the picked tags, any case', () => {
    expect(find({ tags: ['PROMO'] })).toEqual(['a', 'b']);
    expect(find({ tags: ['promo', 'client a'] })).toEqual(['a']);
    expect(find({ tags: ['prom'] })).toEqual([]);
  });

  it('filters by brand, by preset, and by having none', () => {
    expect(find({ brandId: 'acme' })).toEqual(['a', 'b']);
    expect(find({ brandId: null })).toEqual(['c']);
    expect(find({ presetId: null })).toEqual(['b']);
    expect(find({ presetId: 'gone' })).toEqual(['c']);
  });

  it('filters by format', () => {
    expect([find({ format: 'landscape' }), find({ format: 'portrait' }), find({ format: 'square' })]).toEqual([['b'], ['a'], ['c']]);
  });

  it('puts the filters together, down to no match', () => {
    expect(find({ text: 'race', tags: ['promo'], brandId: 'acme', presetId: 'shorts', format: 'portrait' })).toEqual(['a']);
    expect(find({ tags: ['promo'], format: 'square' })).toEqual([]);
  });

  it('hides done projects alone and combined with tags, and counts as filtering', () => {
    expect(isFiltering({ ...EMPTY_QUERY, hideDone: true })).toBe(true);
    expect(find({ hideDone: true })).toEqual(['b', 'c']);
    expect(find({ hideDone: true, tags: ['promo'] })).toEqual(['b']);
    expect(find({ hideDone: true, tags: ['client a'] })).toEqual([]);
  });
});

describe('sortProjects', () => {
  const ids = (sort: 'updated' | 'name' | 'created') => sortProjects(PROJECTS, sort).map((p) => p.id);
  it('sorts by last change, by name (2 before 10) and by creation', () => {
    expect(ids('updated')).toEqual(['b', 'c', 'a']);
    expect(ids('name')).toEqual(['c', 'b', 'a']);
    expect(ids('created')).toEqual(['a', 'c', 'b']);
    expect(PROJECTS.map((p) => p.id)).toEqual(['a', 'b', 'c']);
  });
});

describe('collectTags', () => {
  it('counts a tag once per spelling-insensitive name and keeps a picked one nobody has', () => {
    expect(collectTags(PROJECTS)).toEqual([{ tag: 'Client A', count: 1 }, { tag: 'Promo', count: 2 }]);
    expect(collectTags(PROJECTS, ['promo', 'old'])).toContainEqual({ tag: 'old', count: 0 });
    expect(collectTags([])).toEqual([]);
  });
});

describe('libraryOptions', () => {
  it('lists the library, then missing ones under their id', () => {
    const library = [{ id: 'shorts', name: 'My shorts' }];
    expect(libraryOptions(library, ['shorts', 'gone', undefined, 'gone', null])).toEqual([
      { id: 'shorts', name: 'My shorts' },
      { id: 'gone', name: 'gone' },
    ]);
  });
});
