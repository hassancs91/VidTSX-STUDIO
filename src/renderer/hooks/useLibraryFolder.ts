import { useCallback, useEffect, useState } from 'react';
import type { LibraryFolderStateResponse } from '@shared/ipc/types';
import type { LibraryFolderState, LibrarySwitchMode } from '@shared/types/library-folder';

const FAILED = "The Studio didn't answer. Try again.";

export interface LibraryFolderApi {
  state: LibraryFolderState | null;
  error: string | null;
  clearError: () => void;
  /** Look again, for a drive that was connected meanwhile. */
  refresh: () => Promise<void>;
  /** null = the default folder. Resolves to whether the change was accepted. */
  startSwitch: (path: string | null, mode: LibrarySwitchMode) => Promise<boolean>;
  stop: () => Promise<boolean>;
  resume: () => Promise<boolean>;
  cancel: () => Promise<boolean>;
  outcomeSeen: () => Promise<boolean>;
}

/** The library folder setting, kept current by the main process's pushes. */
export function useLibraryFolder(): LibraryFolderApi {
  const [state, setState] = useState<LibraryFolderState | null>(null);
  const [error, setError] = useState<string | null>(null);

  const run = useCallback(async (call: () => Promise<LibraryFolderStateResponse>): Promise<boolean> => {
    setError(null);
    try {
      const res = await call();
      if (res.state) setState(res.state);
      if (!res.success) setError(res.error ?? FAILED);
      return res.success;
    } catch {
      setError(FAILED);
      return false;
    }
  }, []);

  const refresh = useCallback(async () => {
    await run(() => window.api.libraryFolderState());
  }, [run]);

  useEffect(() => {
    const off = window.api.onLibraryFolderEvent(setState);
    void refresh();
    return off;
  }, [refresh]);

  return {
    state,
    error,
    clearError: useCallback(() => setError(null), []),
    refresh,
    startSwitch: useCallback((path, mode) => run(() => window.api.libraryFolderSwitch({ path, mode })), [run]),
    stop: useCallback(() => run(() => window.api.libraryFolderStop()), [run]),
    resume: useCallback(() => run(() => window.api.libraryFolderContinue()), [run]),
    cancel: useCallback(() => run(() => window.api.libraryFolderCancel()), [run]),
    outcomeSeen: useCallback(() => run(() => window.api.libraryFolderOutcomeSeen()), [run]),
  };
}
