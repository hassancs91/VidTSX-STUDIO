import { useCallback, useState } from 'react';
import { createRendererLogger } from '@renderer/utils/logger';

const log = createRendererLogger('command-approval');

/** Yes / no to a command waiting for approval (T37). Main decides and
 *  checks everything; this only asks and keeps a plain message on refusal. */
export function useCommandApprovalActions(onAnswered?: () => void) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const answer = useCallback(
    async (jobId: string, yes: boolean) => {
      setBusy(true);
      setError(null);
      try {
        const res = yes ? await window.api.ownCommandsApprove({ id: jobId }) : await window.api.ownCommandsDeny({ id: jobId });
        if (!res.success) setError(res.error ?? (yes ? 'Could not approve the command.' : 'Could not refuse the command.'));
      } catch (err) {
        log.error('Answering a command approval failed', err);
        setError(yes ? 'Could not approve the command.' : 'Could not refuse the command.');
      } finally {
        setBusy(false);
        onAnswered?.();
      }
    },
    [onAnswered],
  );

  return {
    busy,
    error,
    approve: (jobId: string) => answer(jobId, true),
    deny: (jobId: string) => answer(jobId, false),
  };
}
