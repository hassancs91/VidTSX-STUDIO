// Wires command approvals (T37) to the real queue, settings, window and
// system notifications. Only the app's own IPC handlers and the launch call
// use this file; the door never imports it.

import { app, Notification } from 'electron';
import { logEngine } from '../../../logging/log-engine';
import { IPC } from '../../../shared/ipc/channels';
import { getRenderQueue, subscribeRenderQueue } from '../render-queue';
import { mainWindowOnScreen, showWindowAndSend } from '../background';
import { commandGate } from './index';
import { ownCommandSettings } from './own-command-settings';
import { createApprovalService, type ApprovalService } from './approvals';
import { createApprovalWatch } from './approval-watch';
import { createApprovalNotice } from './approval-notice';

const log = logEngine.createLogger('OwnCommands');
let service: ApprovalService | null = null;
let watch: ReturnType<typeof createApprovalWatch> | null = null;

export function getApprovalService(): ApprovalService {
  service ??= createApprovalService({
    queue: getRenderQueue(),
    gate: (job) =>
      job.command ? commandGate(job.command) : Promise.resolve({ ok: false, status: 400, field: 'command', error: 'This job holds no command to run.' }),
    settings: ownCommandSettings,
    now: () => Date.now(),
    log,
  });
  return service;
}

/** Bring the window back with this ask open (a notification's click). */
function openAsk(jobId: string): void {
  showWindowAndSend(IPC.OWN_COMMANDS_OPEN_ASK, { jobId });
}

// App tests only (unpackaged, VIDTSX_E2E_TRAY=1): the notifications shown,
// and their click, which no test can reach on the real desktop.
const testNotices: { shown: string[]; click(jobId: string): void } | null =
  !app.isPackaged && process.env.VIDTSX_E2E_TRAY === '1' ? { shown: [], click: openAsk } : null;
if (testNotices) (globalThis as Record<string, unknown>).__vidtsxApprovalNotices = testNotices;

const announce = createApprovalNotice({
  windowOnScreen: mainWindowOnScreen,
  notify: (ask, { title, body }, onClick) => {
    testNotices?.shown.push(ask.jobId);
    if (!Notification.isSupported()) return testNotices !== null;
    const notice = new Notification({ title, body });
    notice.on('click', onClick);
    notice.show();
    return true;
  },
  openAsk,
  log,
});

/** At launch: tell the user about asks and time out old ones. */
export function startApprovalWatch(): void {
  watch ??= createApprovalWatch({
    service: getApprovalService,
    subscribe: (onChanged) => subscribeRenderQueue({ changed: () => onChanged() }),
    announce: (ask) => void announce(ask),
    after: (fn, ms) => void setTimeout(fn, ms).unref?.(),
    log,
  });
  watch.start();
}
