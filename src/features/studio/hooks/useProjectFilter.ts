import { useCallback, useMemo, useState } from 'react';
import type { StudioProjectSummary } from '@shared/ipc/types';
import { EMPTY_QUERY, filterProjects, isFiltering, sortProjects, type ProjectQuery, type ProjectSort } from '../services/project-filter';

export const HIDE_DONE_STORAGE_KEY = 'studio.projects.hideDone';

function readStoredHideDone(): boolean {
  try {
    return typeof localStorage !== 'undefined' && localStorage.getItem(HIDE_DONE_STORAGE_KEY) === 'true';
  } catch {
    return false;
  }
}

function writeStoredHideDone(hideDone: boolean): void {
  try {
    if (typeof localStorage === 'undefined') return;
    if (hideDone) localStorage.setItem(HIDE_DONE_STORAGE_KEY, 'true');
    else localStorage.removeItem(HIDE_DONE_STORAGE_KEY);
  } catch {
    // Storage unavailable: keep for this session only.
  }
}

function initialState(): { query: ProjectQuery; sort: ProjectSort } {
  const hideDone = readStoredHideDone();
  return {
    query: hideDone ? { ...EMPTY_QUERY, hideDone: true } : EMPTY_QUERY,
    sort: 'updated',
  };
}

// Kept until the app closes: the project screen mounts again around every
// visit to the editor. Only `hideDone` persists across restarts (localStorage).
let kept: { query: ProjectQuery; sort: ProjectSort } | null = null;

function currentKept(): { query: ProjectQuery; sort: ProjectSort } {
  if (!kept) kept = initialState();
  return kept;
}

/** Test helper: simulate a fresh app start so `hideDone` is re-read from storage. */
export function resetProjectFilterSession(): void {
  kept = null;
}

/** The project screen's search, filters and sort, and the projects they leave. */
export function useProjectFilter(projects: readonly StudioProjectSummary[]) {
  const [state, setState] = useState(currentKept);
  const update = useCallback((change: Partial<{ query: ProjectQuery; sort: ProjectSort }>) => {
    const next = { ...currentKept(), ...change };
    kept = next;
    setState(next);
  }, []);

  const setQuery = useCallback(
    (change: Partial<ProjectQuery>) => {
      const nextQuery = { ...currentKept().query, ...change };
      if ('hideDone' in change) writeStoredHideDone(nextQuery.hideDone === true);
      update({ query: nextQuery });
    },
    [update],
  );
  const setSort = useCallback((sort: ProjectSort) => update({ sort }), [update]);
  const clear = useCallback(() => {
    writeStoredHideDone(false);
    update({ query: EMPTY_QUERY });
  }, [update]);

  const { query, sort } = state;
  const shown = useMemo(() => sortProjects(filterProjects(projects, query), sort), [projects, query, sort]);
  return { query, sort, shown, filtering: isFiltering(query), setQuery, setSort, clear };
}
