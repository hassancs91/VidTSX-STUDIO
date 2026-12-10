// How the user hears about a command waiting for approval (T37): with the
// window showing, the in-app prompt is enough; with the window hidden (closed
// to the tray) or minimized, a system notification too, whose click brings
// the window back with the ask open. The notifier is injected for tests.

import type { OwnCommandAsk } from '../../../shared/ipc/types';

export interface ApprovalNoticeDeps {
  /** The main window is on screen (exists, visible, not minimized). */
  windowOnScreen(): boolean;
  /** Shows a notification; false when the system cannot show one. */
  notify(ask: OwnCommandAsk, text: { title: string; body: string }, onClick: () => void): boolean;
  /** Bring the window back and open this ask. */
  openAsk(jobId: string): void;
  log: { info(msg: string, meta?: Record<string, unknown>): void; error(msg: string, err?: unknown): void };
}

export function noticeText(ask: OwnCommandAsk): { title: string; body: string } {
  const who = ask.callerName ? `${ask.callerName} wants` : 'A caller wants';
  const line = ask.command.length > 120 ? `${ask.command.slice(0, 117)}...` : ask.command;
  return { title: 'A command needs your approval', body: `${who} to run "${line}". Click to approve or refuse it in VidTSX.` };
}

/** Returns announce(ask): 'in-app' | 'notified' | 'not-shown'. */
export function createApprovalNotice(deps: ApprovalNoticeDeps): (ask: OwnCommandAsk) => 'in-app' | 'notified' | 'not-shown' {
  return (ask) => {
    try {
      if (deps.windowOnScreen()) return 'in-app';
      if (deps.notify(ask, noticeText(ask), () => deps.openAsk(ask.jobId))) {
        deps.log.info('Command approval asked by a notification', { jobId: ask.jobId });
        return 'notified';
      }
      deps.log.info('Notifications are not supported here; the approval waits in the app', { jobId: ask.jobId });
    } catch (err) {
      deps.log.error('Could not show the approval notification', err);
    }
    return 'not-shown';
  };
}
