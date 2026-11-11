import { BrowserWindow, dialog } from 'electron';
import type { SaveDialogOptions, SaveDialogReturnValue, WebContents } from 'electron';

/**
 * Show a native Save dialog for the window whose renderer asked (G1).
 *
 * - The owner is the SENDER's window, never `BrowserWindow.getFocusedWindow()`:
 *   that is null whenever the OS says the app is not focused (the user switched
 *   away right after clicking, or an automated run), and it may be another window.
 * - A dialog owned by a MINIMIZED window is unusable on Windows: it sits with the
 *   iconic owner and only returns once the owner is restored (measured on
 *   Electron 41), so the owner is restored first.
 * - No window for the sender → an unowned dialog rather than an error.
 * - `VIDTSX_SAVE_PICK=<path>` stands in for the dialog in automated runs (like
 *   `VIDTSX_DIALOG_PICK` for the open picker): that path, as if chosen.
 */
export async function showSaveDialogForSender(
  sender: WebContents,
  options: SaveDialogOptions,
): Promise<SaveDialogReturnValue> {
  const standIn = process.env.VIDTSX_SAVE_PICK?.trim();
  if (standIn) return { canceled: false, filePath: standIn };

  const owner = BrowserWindow.fromWebContents(sender);
  if (!owner || owner.isDestroyed()) return dialog.showSaveDialog(options);
  if (owner.isMinimized()) owner.restore();
  return dialog.showSaveDialog(owner, options);
}
