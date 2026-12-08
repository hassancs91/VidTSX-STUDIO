// The rules of a command's one approval (T37, PLAN step 6, D9), pure so each
// is tested alone: when an ask has waited too long, how a job looks after a
// yes, a no or a timeout, and how the stored list of approved commands
// changes. "The same command" itself is command-identity.ts's sameCommand.

import path from 'path';
import { randomUUID } from 'crypto';
import type { OwnCommandApprovalView, RenderQueueJob } from '../../../shared/ipc/types';
import { sameCommand, type CommandIdentity } from './command-identity';
import { displayCommandLine } from './command-line';
import type { ApprovedCommand } from './own-command-settings';

/** How long a job waits for an answer before it fails (24 hours). */
export const APPROVAL_WAIT_MS = 24 * 60 * 60 * 1000;
export const DENIED_ERROR = 'This command was not approved in VidTSX, so it did not run.';
export const TIMED_OUT_ERROR = 'The approval timed out: nobody approved this command in VidTSX within 24 hours, so it did not run.';
export const NOT_WAITING = 'This command is no longer waiting for approval.';
/** At most this many approved commands are kept (oldest go first). */
export const MAX_APPROVALS = 500;

/** A waiting command job the user has not answered yet. */
export function awaitsAnswer(job: RenderQueueJob): boolean {
  return job.kind === 'command' && job.status === 'queued' && job.approvalAskedAt !== undefined;
}

export function askExpired(job: RenderQueueJob, now: number): boolean {
  return awaitsAnswer(job) && now - (job.approvalAskedAt ?? now) >= APPROVAL_WAIT_MS;
}

/** The job after a no or a timeout: failed, with the reason, nothing ran. */
export function unansweredRecord(job: RenderQueueJob, error: string, now: number): RenderQueueJob {
  return { ...job, status: 'error', error, approvalAskedAt: undefined, completedAt: now };
}

/** The job after a yes: an ordinary waiting job. */
export function approvedRecord(job: RenderQueueJob): RenderQueueJob {
  return { ...job, approvalAskedAt: undefined };
}

/** The list with this command added, unless an approval already covers it. */
export function withApproval(list: readonly ApprovedCommand[], identity: CommandIdentity, now: number, platform: NodeJS.Platform = process.platform): ApprovedCommand[] {
  if (list.some((a) => sameCommand(a, identity, platform))) return [...list];
  const added: ApprovedCommand = { ...identity, id: randomUUID(), approvedAt: now };
  return [...list, added].slice(-MAX_APPROVALS);
}

/** The list without the approval with this id; null when there is none. */
export function withoutApproval(list: readonly ApprovedCommand[], id: string): ApprovedCommand[] | null {
  const kept = list.filter((a) => a.id !== id);
  return kept.length === list.length ? null : kept;
}

/** How an approval shows in Settings: the program's name, then the
 *  arguments that must match (the script; later arguments may change). */
export function approvalView(a: ApprovedCommand): OwnCommandApprovalView {
  const program = path.win32.basename(a.program).replace(/\.(exe|com)$/i, '');
  const exact = a.lead === null;
  return {
    id: a.id,
    folder: a.folder,
    command: displayCommandLine(program, exact ? a.args : (a.lead ?? [])),
    exact,
    approvedAt: a.approvedAt,
  };
}

/** Settings' list: approvals grouped by folder, folders in name order. */
export function approvalsByFolder(list: readonly ApprovedCommand[]): { folder: string; approvals: OwnCommandApprovalView[] }[] {
  const groups = new Map<string, OwnCommandApprovalView[]>();
  for (const a of list) {
    const view = approvalView(a);
    groups.set(a.folder, [...(groups.get(a.folder) ?? []), view]);
  }
  return [...groups.entries()].sort(([x], [y]) => x.localeCompare(y)).map(([folder, approvals]) => ({ folder, approvals }));
}
