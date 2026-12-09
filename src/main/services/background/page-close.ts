// A close started by the page (window.close(), T143). Chromium closes a window
// its own script closes at once, with no 'close' event, so the close-to-tray
// and quit-question handlers never ran. The renderer sends the close here
// instead, and main closes the window the way its X does, so those run.

import { BrowserWindow, type WebContents } from 'electron';
import { logEngine } from '../../../logging/log-engine';

const log = logEngine.createLogger('Background');

/** Close the window that holds this page, as the window's X would. False when
 *  the page has no window (or it is already gone). */
export function closeWindowForPage(sender: WebContents): boolean {
  const win = BrowserWindow.fromWebContents(sender);
  if (!win || win.isDestroyed()) {
    log.warn('A page asked to close its window, but it has none');
    return false;
  }
  log.info('The page asked to close its window');
  win.close();
  return true;
}
