import { useCallback, useEffect, useState } from 'react';
import type { DoorState } from '@shared/ipc/types';

/** Settings > Outside access (T28): the door's state, on/off, port, and the
 *  token (asked for only when the user clicks Show). Main checks every value. */
export function useOutsideAccess() {
  const [state, setState] = useState<DoorState | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [token, setToken] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  const load = useCallback(async () => {
    setLoadError(null);
    try {
      const res = await window.api.doorStateGet();
      if (res.success && res.state) setState(res.state);
      else setLoadError(res.error ?? 'Could not read the outside access settings.');
    } catch {
      setLoadError('Could not read the outside access settings.');
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const run = useCallback(async (call: () => Promise<{ success: boolean; state?: DoorState; error?: string }>, fallback: string) => {
    setBusy(true);
    setActionError(null);
    try {
      const res = await call();
      if (res.state) setState(res.state);
      if (!res.success) setActionError(res.error ?? fallback);
      return res.success;
    } catch {
      setActionError(fallback);
      return false;
    } finally {
      setBusy(false);
    }
  }, []);

  const setEnabled = useCallback(
    (enabled: boolean) => run(() => window.api.doorSet({ enabled }), 'Could not change outside access.'),
    [run],
  );
  const setPort = useCallback(
    (port: string) => {
      setCopied(false);
      return run(() => window.api.doorSet({ port }), 'Could not change the port.');
    },
    [run],
  );
  const showToken = useCallback(async () => {
    setActionError(null);
    try {
      const res = await window.api.doorTokenShow();
      if (res.success && res.token) setToken(res.token);
      else setActionError(res.error ?? 'Could not read the token.');
    } catch {
      setActionError('Could not read the token.');
    }
  }, []);
  const hideToken = useCallback(() => setToken(null), []);
  const regenerate = useCallback(async () => {
    setToken(null);
    setCopied(false);
    return run(() => window.api.doorTokenRegenerate(), 'Could not make a new token.');
  }, [run]);

  /** T34: main copies the Claude Code setup command (with the token) itself. */
  const copySetup = useCallback(async () => {
    const ok = await run(() => window.api.doorSetupCopy(), 'Could not copy the setup command.');
    setCopied(ok);
    return ok;
  }, [run]);

  return { state, loadError, actionError, busy, token, copied, reload: load, setEnabled, setPort, showToken, hideToken, regenerate, copySetup };
}
