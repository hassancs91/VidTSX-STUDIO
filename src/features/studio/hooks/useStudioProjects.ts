import { useCallback, useEffect, useRef, useState } from 'react';
import type { StudioProjectCreateRequest, StudioProjectSummary } from '@shared/ipc/types';

type Status = 'loading' | 'ready' | 'error';

interface State {
  status: Status;
  projects: StudioProjectSummary[];
  root: string;
  error: string | null;
}

export function useStudioProjects() {
  const [state, setState] = useState<State>({
    status: 'loading',
    projects: [],
    root: '',
    error: null,
  });

  const projectsRef = useRef(state.projects);
  projectsRef.current = state.projects;

  const refresh = useCallback(async () => {
    const res = await window.api.studioProjectList();
    if (res.success && res.projects) {
      setState({ status: 'ready', projects: res.projects, root: res.root ?? '', error: null });
    } else {
      setState((prev) => ({
        ...prev,
        status: 'error',
        error: res.error ?? 'Failed to load projects',
      }));
    }
  }, []);

  useEffect(() => {
    void refresh();
    // W6: the editor's close writes the poster after this list may already
    // have been read — re-list when main says it is done.
    const handler = () => void refresh();
    window.addEventListener('vidtsx:studio-projects-changed', handler);
    return () => window.removeEventListener('vidtsx:studio-projects-changed', handler);
  }, [refresh]);

  const create = useCallback(
    async (req: StudioProjectCreateRequest): Promise<string | null> => {
      const res = await window.api.studioProjectCreate(req);
      if (!res.success || !res.project) {
        setState((prev) => ({ ...prev, error: res.error ?? 'Failed to create project' }));
        return null;
      }
      await refresh();
      return res.project.id;
    },
    [refresh],
  );

  const remove = useCallback(async (id: string): Promise<boolean> => {
    const res = await window.api.studioProjectDelete({ id });
    if (!res.success) {
      setState((prev) => ({ ...prev, error: res.error ?? 'Failed to delete project' }));
      return false;
    }
    setState((prev) => ({ ...prev, projects: prev.projects.filter((p) => p.id !== id) }));
    return true;
  }, []);

  /** Shows at once; a refused save puts the old tags back and says why. */
  const setTags = useCallback(async (id: string, tags: string[]): Promise<boolean> => {
    const before = projectsRef.current.find((p) => p.id === id)?.tags ?? [];
    const put = (next: string[], error: string | null) =>
      setState((prev) => ({ ...prev, error, projects: prev.projects.map((p) => (p.id === id ? { ...p, tags: next } : p)) }));
    put(tags, null);
    try {
      const res = await window.api.studioProjectTagsSet({ id, tags });
      if (res.success) return true;
      put(before, res.error ?? 'The tags could not be saved. Try again.');
    } catch {
      put(before, 'The tags could not be saved. Try again.');
    }
    return false;
  }, []);

  /** Shows at once; a refused save puts the old done state back and says why. */
  const setDone = useCallback(async (id: string, done: boolean): Promise<boolean> => {
    const before = projectsRef.current.find((p) => p.id === id)?.doneAt;
    const put = (doneAt: string | undefined, error: string | null) =>
      setState((prev) => ({
        ...prev,
        error,
        projects: prev.projects.map((p) => {
          if (p.id !== id) return p;
          const { doneAt: _old, ...rest } = p;
          return doneAt ? { ...rest, doneAt } : rest;
        }),
      }));
    put(done ? new Date().toISOString() : undefined, null);
    try {
      const res = await window.api.studioProjectDoneSet({ id, done });
      if (res.success) {
        put(res.doneAt, null);
        return true;
      }
      put(before, res.error ?? 'Could not update this project. Try again.');
    } catch {
      put(before, 'Could not update this project. Try again.');
    }
    return false;
  }, []);

  const changeRoot = useCallback(async (): Promise<boolean> => {
    const picked = await window.api.dialogOpenFolder();
    if (picked.canceled || !picked.folderPath) return false;
    const res = await window.api.studioRootSet({ root: picked.folderPath });
    if (!res.success) {
      setState((prev) => ({ ...prev, error: res.error ?? 'Failed to set projects folder' }));
      return false;
    }
    await refresh();
    return true;
  }, [refresh]);

  return {
    status: state.status,
    projects: state.projects,
    root: state.root,
    error: state.error,
    refresh,
    create,
    remove,
    setTags,
    setDone,
    changeRoot,
  };
}
