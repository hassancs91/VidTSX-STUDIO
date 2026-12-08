import { useCallback, useEffect, useState } from 'react';
import type { OwnCommandsResponse, OwnCommandsState } from '@shared/ipc/types';

/** Settings > Outside access > own commands (T36/T37): on/off, the allowed
 *  folders and the approved commands. Main checks every value; this only asks and shows. */
export function useOwnCommands() {
  const [state, setState] = useState<OwnCommandsState | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    setLoadError(null);
    try {
      const res = await window.api.ownCommandsGet();
      if (res.success && res.state) setState(res.state);
      else setLoadError(res.error ?? 'Could not read the command settings.');
    } catch {
      setLoadError('Could not read the command settings.');
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const run = useCallback(async (call: () => Promise<OwnCommandsResponse>, fallback: string) => {
    setBusy(true);
    setActionError(null);
    try {
      const res = await call();
      if (res.state) setState(res.state);
      if (!res.success) setActionError(res.error ?? fallback);
    } catch {
      setActionError(fallback);
    } finally {
      setBusy(false);
    }
  }, []);

  const setEnabled = useCallback((enabled: boolean) => run(() => window.api.ownCommandsSet({ enabled }), 'Could not change the setting.'), [run]);

  const removeFolder = useCallback(
    (folder: string) => {
      if (!state) return Promise.resolve();
      return run(() => window.api.ownCommandsSet({ folders: state.folders.filter((f) => f !== folder) }), 'Could not remove the folder.');
    },
    [run, state],
  );

  const removeApproval = useCallback(
    (id: string) => run(() => window.api.ownCommandsRemoveApproval({ id }), 'Could not remove the approved command.'),
    [run],
  );

  const addFolder = useCallback(async () => {
    if (!state) return;
    setActionError(null);
    try {
      const picked = await window.api.ownCommandsPickFolder();
      if (!picked.success) {
        setActionError(picked.error ?? 'Could not open the folder picker.');
        return;
      }
      if (picked.cancelled || !picked.folder) return;
      const folder = picked.folder;
      await run(() => window.api.ownCommandsSet({ folders: [...state.folders, folder] }), 'Could not add the folder.');
    } catch {
      setActionError('Could not add the folder.');
    }
  }, [run, state]);

  return { state, loadError, actionError, busy, reload: load, setEnabled, addFolder, removeFolder, removeApproval };
}
