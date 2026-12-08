// Start now (T19, PLAN decision D6): what forcing a job does, decided from the
// row as the Queue screen sees it. Pure, so every refusal is tested alone.
// Only the person at the app can force a job: the scheduler's startNow is
// called by the in-app IPC handler and nothing else (force-guard.test.ts).

import type { RenderQueueJob } from '../../../shared/ipc/types';
import { canStartNow } from '../../../shared/render-start-now';

export type ForceDecision =
  | { kind: 'start' }
  /** Already running or finished: Start now does nothing. */
  | { kind: 'nothing' }
  | { kind: 'refuse'; error: string };

export const APPROVAL_REFUSAL = 'This render waits for your approval of its command, so it cannot be started now. Approve it first.';

/**
 * @param job the row as the screen sees it (with its wait reason)
 * @param heldDrive the nearly full drive holding it (T16), if any
 * @param running the engine for this id is still running (e.g. still stopping)
 */
export function forceDecision(job: RenderQueueJob, heldDrive: string | undefined, running: boolean): ForceDecision {
  if (job.status !== 'queued') return { kind: 'nothing' };
  if (!canStartNow(job)) return { kind: 'refuse', error: APPROVAL_REFUSAL };
  if (running) return { kind: 'refuse', error: 'This render is still stopping. Try again in a moment.' };
  // The free-space floor still holds a forced job: filling the drive would
  // fail this render and others. The user can free space or lower the floor.
  if (heldDrive) {
    return {
      kind: 'refuse',
      error: `Drive ${heldDrive} is nearly full, so this render cannot start. Free some space or lower "Free space to keep" in Settings > Render queue.`,
    };
  }
  return { kind: 'start' };
}
