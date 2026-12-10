// Asks "keep rendering or quit?" with a native dialog (T26). A native box
// works while the window is hidden in the tray, and over any screen.

import { app, BrowserWindow, dialog } from 'electron';
import { quitQuestion, type QuitAnswer, type RunningWork } from './quit-guard';

interface QuitAskHook {
  asks: number;
}

/** App tests only (an unpackaged build with VIDTSX_E2E_QUIT_ANSWER = keep | quit):
 *  answer without a dialog, which no test can click, and count the questions. */
function testAnswer(): QuitAnswer | null {
  if (app.isPackaged) return null;
  const answer = process.env.VIDTSX_E2E_QUIT_ANSWER;
  if (answer !== 'keep' && answer !== 'quit') return null;
  const g = globalThis as unknown as { __vidtsxQuitAsk?: QuitAskHook };
  g.__vidtsxQuitAsk ??= { asks: 0 };
  g.__vidtsxQuitAsk.asks += 1;
  return answer;
}

export async function askBeforeQuit(work: RunningWork, parent: BrowserWindow | null): Promise<QuitAnswer> {
  const fake = testAnswer();
  if (fake) return fake;
  const question = quitQuestion(work);
  const options = {
    type: 'warning' as const,
    title: 'VidTSX Studio',
    message: question.message,
    detail: question.detail,
    buttons: question.buttons,
    defaultId: 0,
    cancelId: 0,
    noLink: true,
  };
  // Over the window when it is on screen; on its own when the app is in the tray.
  const owner = parent && !parent.isDestroyed() && parent.isVisible() ? parent : null;
  const result = owner ? await dialog.showMessageBox(owner, options) : await dialog.showMessageBox(options);
  return result.response === 1 ? 'quit' : 'keep';
}
