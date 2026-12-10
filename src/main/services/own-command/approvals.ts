// The answers to a command's approval ask (T37, D9): yes, no, the 24-hour
// timeout, the waiting asks, and removing a stored approval. Called only by
// the app's own IPC handlers and its timer: the door and the MCP tools have no
// path here, so nothing from outside can approve a command.

import type { OwnCommandAsk, RenderQueueJob } from '../../../shared/ipc/types';
import type { GateResult } from './command-gate';
import type { ApprovedCommand } from './own-command-settings';
import {
  APPROVAL_WAIT_MS,
  approvedRecord,
  askExpired,
  awaitsAnswer,
  DENIED_ERROR,
  NOT_WAITING,
  TIMED_OUT_ERROR,
  unansweredRecord,
  withApproval,
  withoutApproval,
} from './approval-rules';

export interface ApprovalDeps {
  queue: {
    list(): RenderQueueJob[];
    get(id: string): RenderQueueJob | null;
    amendWaiting(id: string, change: (job: RenderQueueJob) => RenderQueueJob): boolean;
  };
  gate(job: RenderQueueJob): Promise<GateResult>;
  settings: { approvals(): ApprovedCommand[]; saveApprovals(list: ApprovedCommand[]): void };
  now(): number;
  log: { info(msg: string, meta?: Record<string, unknown>): void };
}

export type ApprovalAnswer = { ok: true } | { ok: false; error: string };

export interface ApprovalService {
  asks(): OwnCommandAsk[];
  approve(jobId: string): Promise<ApprovalAnswer>;
  deny(jobId: string): ApprovalAnswer;
  /** Fail every ask older than 24 hours; returns how many. */
  expire(): number;
  remove(approvalId: string): ApprovalAnswer;
}

export function createApprovalService(deps: ApprovalDeps): ApprovalService {
  const waiting = (id: string): RenderQueueJob | null => {
    const job = deps.queue.get(id);
    return job && awaitsAnswer(job) ? job : null;
  };
  const fail = (job: RenderQueueJob, error: string): void => {
    deps.queue.amendWaiting(job.id, (j) => unansweredRecord(j, error, deps.now()));
  };

  /** Every other waiting ask the stored list now covers starts too. */
  async function releaseCovered(): Promise<number> {
    let released = 0;
    for (const job of deps.queue.list().filter(awaitsAnswer)) {
      const gate = await deps.gate(job);
      if (gate.ok && gate.approved && waiting(job.id) && deps.queue.amendWaiting(job.id, approvedRecord)) released++;
    }
    return released;
  }

  return {
    asks: () =>
      deps.queue
        .list()
        .filter(awaitsAnswer)
        .map((job) => ({
          jobId: job.id,
          command: job.fileName,
          folder: job.filePath,
          ...(job.callerName ? { callerName: job.callerName } : {}),
          askedAt: job.approvalAskedAt ?? 0,
          expiresAt: (job.approvalAskedAt ?? 0) + APPROVAL_WAIT_MS,
        })),

    async approve(jobId) {
      const job = waiting(jobId);
      if (!job) return { ok: false, error: NOT_WAITING };
      if (askExpired(job, deps.now())) {
        fail(job, TIMED_OUT_ERROR);
        return { ok: false, error: TIMED_OUT_ERROR };
      }
      // The gate again: the feature, the folder and the program as they are now.
      const gate = await deps.gate(job);
      if (!gate.ok) {
        fail(job, gate.error);
        deps.log.info('Command approval refused by the gate; job failed', { jobId, reason: gate.error });
        return { ok: false, error: gate.error };
      }
      if (!waiting(jobId)) return { ok: false, error: NOT_WAITING };
      if (!gate.approved) deps.settings.saveApprovals(withApproval(deps.settings.approvals(), gate.identity, deps.now()));
      deps.queue.amendWaiting(jobId, approvedRecord);
      const others = await releaseCovered();
      deps.log.info('Command approved in the app', { jobId, folder: gate.folder, alsoReleased: others });
      return { ok: true };
    },

    deny(jobId) {
      const job = waiting(jobId);
      if (!job) return { ok: false, error: NOT_WAITING };
      fail(job, DENIED_ERROR);
      deps.log.info('Command not approved in the app; job failed', { jobId });
      return { ok: true };
    },

    expire() {
      const now = deps.now();
      const old = deps.queue.list().filter((job) => askExpired(job, now));
      for (const job of old) fail(job, TIMED_OUT_ERROR);
      if (old.length > 0) deps.log.info('Command approvals timed out', { jobs: old.length });
      return old.length;
    },

    remove(approvalId) {
      const kept = withoutApproval(deps.settings.approvals(), approvalId);
      if (!kept) return { ok: false, error: 'That approved command is no longer on the list.' };
      deps.settings.saveApprovals(kept);
      deps.log.info('Approved command removed', { approvalId });
      return { ok: true };
    },
  };
}
