import { useCallback, useState } from 'react';

export interface ClaudeSignInState {
  opening: boolean;
  /** null = nothing tried yet; otherwise the last attempt's outcome. */
  result: { success: boolean; error?: string } | null;
  signIn: () => Promise<void>;
}

/**
 * C1: opens Claude Code's sign-in in its own window, run from the copy the
 * app ships with its updater off — signing in by hand with that exe let it
 * update itself and rename the app's copy away.
 */
export function useClaudeSignIn(): ClaudeSignInState {
  const [opening, setOpening] = useState(false);
  const [result, setResult] = useState<ClaudeSignInState['result']>(null);

  const signIn = useCallback(async () => {
    setOpening(true);
    try {
      setResult(await window.api.llmClaudeSignIn());
    } catch (err) {
      setResult({ success: false, error: err instanceof Error ? err.message : String(err) });
    } finally {
      setOpening(false);
    }
  }, []);

  return { opening, result, signIn };
}
