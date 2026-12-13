import { useCallback, useEffect, useRef, useState } from 'react';
import type { LibraryFolderCheckResponse } from '@shared/ipc/types';
import type { LibraryFolderCheck } from '@shared/types/library-folder';

const TYPING_PAUSE_MS = 400;

/** Checks the folder in the path box after a pause in typing. null = the default folder, '' = nothing typed yet. */
export function useFolderCheck(path: string | null) {
  const [check, setCheck] = useState<LibraryFolderCheck | null>(null);
  const [checking, setChecking] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const latest = useRef(0);

  const run = useCallback(async (call: () => Promise<LibraryFolderCheckResponse>) => {
    const turn = ++latest.current;
    setChecking(true);
    setError(null);
    try {
      const res = await call();
      if (turn !== latest.current) return; // a newer path is being checked
      setCheck(res.check ?? null);
      if (!res.success) setError(res.error ?? "The folder couldn't be checked. Try again.");
    } catch {
      if (turn === latest.current) setError("The folder couldn't be checked. Try again.");
    }
    if (turn === latest.current) setChecking(false);
  }, []);

  useEffect(() => {
    latest.current += 1; // forget an answer about the old path
    setCheck(null);
    setError(null);
    setChecking(false);
    if (path !== null && path.trim() === '') return undefined;
    const timer = setTimeout(() => void run(() => window.api.libraryFolderCheck({ path })), path === null ? 0 : TYPING_PAUSE_MS);
    return () => clearTimeout(timer);
  }, [path, run]);

  const create = useCallback(() => run(() => window.api.libraryFolderCreate({ path })), [path, run]);
  return { check, checking, error, create };
}
