import { useCallback, useMemo, useState } from 'react';
import type { StudioProjectSummary } from '@shared/ipc/types';
import { EMPTY_QUERY, filterProjects, isFiltering, sortProjects, type ProjectQuery, type ProjectSort } from '../services/project-filter';

// Kept until the app closes: the project screen mounts again around every
// visit to the editor.
let kept: { query: ProjectQuery; sort: ProjectSort } = { query: EMPTY_QUERY, sort: 'updated' };

/** The project screen's search, filters and sort, and the projects they leave. */
export function useProjectFilter(projects: readonly StudioProjectSummary[]) {
  const [state, setState] = useState(kept);
  const update = useCallback((change: Partial<typeof kept>) => {
    kept = { ...kept, ...change };
    setState(kept);
  }, []);

  const setQuery = useCallback((change: Partial<ProjectQuery>) => update({ query: { ...kept.query, ...change } }), [update]);
  const setSort = useCallback((sort: ProjectSort) => update({ sort }), [update]);
  const clear = useCallback(() => update({ query: EMPTY_QUERY }), [update]);

  const { query, sort } = state;
  const shown = useMemo(() => sortProjects(filterProjects(projects, query), sort), [projects, query, sort]);
  return { query, sort, shown, filtering: isFiltering(query), setQuery, setSort, clear };
}
