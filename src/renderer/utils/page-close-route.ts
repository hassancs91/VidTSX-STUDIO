// The page's window.close() goes through main (T143). Left alone, Chromium
// destroys the window at once and skips close to the tray and the quit
// question; main closes it the way the window's X does instead.

interface CloseTarget {
  close: () => void;
}

type AskMainToClose = () => Promise<{ success: boolean; error?: string }>;

/** Replace `target.close` (the window) with a request to main. A refused or
 *  failed request leaves the window open and is reported to `onFailed`. */
export function installPageCloseRoute(
  target: CloseTarget,
  askMain: AskMainToClose,
  onFailed: (message: string) => void,
): void {
  target.close = () => {
    void (async () => {
      try {
        const result = await askMain();
        if (!result.success) onFailed(result.error ?? 'The window could not be closed.');
      } catch (err) {
        onFailed(err instanceof Error ? err.message : String(err));
      }
    })();
  };
}
