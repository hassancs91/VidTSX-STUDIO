// Watches for command jobs that wait for the user's yes (T37): tells the user
// once per new ask (an in-app prompt is always there; a tray notification
// when the window is hidden), and fails asks older than 24 hours, checked a
// few seconds after launch and then every 10 minutes.

import type { OwnCommandAsk } from '../../../shared/ipc/types';
import type { ApprovalService } from './approvals';

export const EXPIRY_CHECK_MS = 10 * 60 * 1000;
export const FIRST_CHECK_MS = 5_000;

export interface ApprovalWatchDeps {
  service: () => ApprovalService;
  /** Hear queue changes; returns the unsubscribe. */
  subscribe(onChanged: () => void): () => void;
  /** Tell the user about one new ask. */
  announce(ask: OwnCommandAsk): void;
  /** Run fn after ms (unref'd in the app). */
  after(fn: () => void, ms: number): void;
  log: { error(msg: string, err?: unknown): void };
}

export function createApprovalWatch(deps: ApprovalWatchDeps): { start(): void; stop(): void; scan(): void } {
  const told = new Set<string>();
  let unsubscribe: (() => void) | null = null;
  let stopped = false;

  function scan(): void {
    try {
      const asks = deps.service().asks();
      const now = new Set(asks.map((a) => a.jobId));
      for (const id of told) if (!now.has(id)) told.delete(id);
      for (const ask of asks) {
        if (told.has(ask.jobId)) continue;
        told.add(ask.jobId);
        deps.announce(ask);
      }
    } catch (err) {
      deps.log.error('Could not look for commands waiting for approval', err);
    }
  }

  function tick(): void {
    if (stopped) return;
    try {
      deps.service().expire();
    } catch (err) {
      deps.log.error('Could not time out old command approvals', err);
    }
    scan();
    deps.after(tick, EXPIRY_CHECK_MS);
  }

  return {
    start() {
      if (unsubscribe) return;
      stopped = false;
      unsubscribe = deps.subscribe(scan);
      deps.after(tick, FIRST_CHECK_MS);
    },
    stop() {
      stopped = true;
      unsubscribe?.();
      unsubscribe = null;
    },
    scan,
  };
}
