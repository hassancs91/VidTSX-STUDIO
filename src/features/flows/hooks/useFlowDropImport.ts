// The Flows gallery's drop zone (B-inv-8, FIXLOG X-F2a): a dropped
// `.vidtsxflow` takes the SAME import the Import button uses, so every file
// gets the "Import a flow … Cancel / Install" question. Several dropped files
// wait in a list and are imported one at a time: the next one is taken only
// when no import is running and no question is open.

import { useCallback, useEffect, useState } from 'react';
import { usePackageDropZone, type PackageDropZone } from '@shared/hooks/usePackageDropZone';
import { enqueueDropPaths, takeNextDrop } from '@shared/package-drop';

/**
 * @param importFlow the screen's import for a file on disk. It is called with
 *   the path ALONE: that is the route that asks before it installs.
 * @param questionOpen the import question is on screen (answer it first)
 * @param onMessage where the screen shows an import error
 */
export function useFlowDropImport(
  importFlow: (path: string) => Promise<void>,
  questionOpen: boolean,
  onMessage: (message: string) => void,
): PackageDropZone {
  const [queue, setQueue] = useState<string[]>([]);
  // State, not a ref: an import that ends with no question (a broken package
  // → an error toast) must run the effect again, or the rest of the list stalls.
  const [busy, setBusy] = useState(false);

  const enqueue = useCallback((paths: string[]) => setQueue((prev) => enqueueDropPaths(prev, paths)), []);
  const drop = usePackageDropZone('flow', enqueue, onMessage);

  useEffect(() => {
    const taken = takeNextDrop(queue, questionOpen || busy);
    if (!taken) return;
    setBusy(true);
    setQueue(taken.rest);
    void (async () => {
      try {
        await importFlow(taken.next);
      } finally {
        setBusy(false);
      }
    })();
  }, [queue, questionOpen, busy, importFlow]);

  return drop;
}
