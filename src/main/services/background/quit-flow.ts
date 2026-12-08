// The app's one quit question (T26), shared by the window's close and the
// app's before-quit (tray Quit, any app.quit). Glue around quit-guard.ts:
// stops the Electron event, asks, and repeats the quit after "Quit anyway".

import type { BrowserWindow } from 'electron';
import { logEngine } from '../../../logging/log-engine';
import { createQuitGuard, type RunningWork } from './quit-guard';
import { askBeforeQuit } from './quit-prompt';

const log = logEngine.createLogger('Background');

interface QuitFlowDeps {
  /** Running renders, split by what a quit does to them (T117). */
  running(): RunningWork;
  /** An update is installing: its quit never asks. */
  installing(): boolean;
  window(): BrowserWindow | null;
}

let deps: QuitFlowDeps = { running: () => ({ queue: 0, attached: 0 }), installing: () => false, window: () => null };
let sessionEnding = false;

const guard = createQuitGuard({
  running: () => {
    const work = deps.running();
    return work.queue + work.attached;
  },
  bypass: () => sessionEnding || deps.installing(),
  // Counted again when asking, for the split the words need.
  ask: () => askBeforeQuit(deps.running(), deps.window()),
  log,
});

export function configureQuitFlow(next: QuitFlowDeps): void {
  deps = next;
}

/** Windows is signing out or shutting down: never hold that up with a question.
 *  A render cut off then returns to the queue on the next launch. */
export function markSessionEnding(): void {
  sessionEnding = true;
}

/** True: the quit or close goes on. False: it was stopped (asking, or the
 *  question is already up); `resume` repeats it after "Quit anyway". */
export function quitMayProceed(event: { preventDefault(): void }, resume: () => void): boolean {
  if (guard.request(resume)) return true;
  event.preventDefault();
  return false;
}

/** The question is on screen; a close meanwhile is held, not flushed. */
export function quitQuestionOpen(): boolean {
  return guard.asking();
}
