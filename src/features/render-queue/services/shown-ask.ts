// Which command ask the approval prompt shows (T132): the prompt holds on to
// a job id, never a position, so an ask that goes away (cancelled through the
// door, answered on its Queue row) never slides another ask under the user's
// click. Pure, so each rule is tested without the screen.

import type { OwnCommandAsk } from '@shared/ipc/types';

/** How long Approve stays held after the shown command changes. */
export const APPROVE_HOLD_MS = 1000;

export interface ShownAsk {
  /** The ask on screen: the live one, or the last copy of one that went away. */
  ask: OwnCommandAsk | null;
  /** True when the ask the user was reading is no longer waiting. */
  gone: boolean;
  /** 1-based place of the shown ask among the waiting ones (0 when gone). */
  place: number;
}

/** The ask to show for `currentId`; with none chosen yet, the first one. */
export function shownAsk(asks: readonly OwnCommandAsk[], currentId: string | null, lastSeen: OwnCommandAsk | null): ShownAsk {
  if (currentId === null) return asks.length > 0 ? { ask: asks[0], gone: false, place: 1 } : { ask: null, gone: false, place: 0 };
  const at = asks.findIndex((a) => a.jobId === currentId);
  if (at >= 0) return { ask: asks[at], gone: false, place: at + 1 };
  return { ask: lastSeen && lastSeen.jobId === currentId ? lastSeen : null, gone: true, place: 0 };
}

/** The id Next moves to: the ask after the current one, wrapping; the first when the current one is gone. */
export function nextAskId(asks: readonly OwnCommandAsk[], currentId: string | null): string | null {
  if (asks.length === 0) return null;
  const at = asks.findIndex((a) => a.jobId === currentId);
  return asks[at < 0 ? 0 : (at + 1) % asks.length].jobId;
}

/** What the prompt's polite live region reads out (T134): empty with nothing waiting. */
export function askAnnouncement(waiting: number): string {
  if (waiting <= 0) return '';
  return waiting === 1 ? 'A command needs your approval.' : `${waiting} commands need your approval.`;
}
