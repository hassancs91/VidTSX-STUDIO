import { BrowserWindow, dialog } from 'electron';
import type { OpenDialogOptions, OpenDialogReturnValue, WebContents } from 'electron';

/**
 * Show a native Open dialog for the window whose renderer asked (X-G1b): the twin of
 * `showSaveDialogForSender` in save-dialog.ts (G1).
 *
 * - The owner is the SENDER's window, never `BrowserWindow.getFocusedWindow()`.
 * - A dialog owned by a MINIMIZED window is unusable on Windows: it sits with the iconic
 *   owner and only returns once the owner is restored, so the owner is restored first.
 * - No window for the sender, or a window that is gone → an unowned dialog rather than an error.
 *
 * There is no stand-in for automated runs here: each caller keeps its own
 * (`VIDTSX_PACK_PICK`, `VIDTSX_DIALOG_PICK`, …) and does not reach the dialog when it is set.
 */
export async function showOpenDialogForSender(
  sender: WebContents,
  options: OpenDialogOptions,
): Promise<OpenDialogReturnValue> {
  const owner = BrowserWindow.fromWebContents(sender);
  if (!owner || owner.isDestroyed()) return dialog.showOpenDialog(options);
  if (owner.isMinimized()) owner.restore();
  return dialog.showOpenDialog(owner, options);
}
