// What the door shows of a queue job (T29): enough to follow it, nothing
// internal (no bundle URLs, no props).

import path from 'path';
import { downloadAddress } from './finished-file';
import type { RenderQueueJob } from '../../../shared/ipc/types';

export interface DoorJob {
  id: string;
  state: RenderQueueJob['status'];
  progress: number;
  source: string;
  callerName?: string;
  compositionId: string;
  fileName: string;
  outputFile: string;
  /** A finished job (T137): the door address that serves its file. */
  download?: string;
  codec: string;
  fileSize?: number;
  error?: string;
  waitReason?: string;
  createdAt: number;
  startedAt?: number;
  completedAt?: number;
  /** Own-command jobs (T36): the command line, its folder, the time it took,
   *  and on failure the last 50 lines of its log. */
  kind?: 'command';
  command?: string;
  folder?: string;
  durationMs?: number;
  logTail?: string;
  note?: string;
}

export const APPROVAL_NOTE = 'This command is new for its folder, so it waits until the user approves it in VidTSX. It fails if nobody answers within 24 hours.';

function commandFields(job: RenderQueueJob): Partial<DoorJob> {
  if (job.kind !== 'command') return {};
  return {
    kind: 'command',
    command: job.fileName,
    folder: job.filePath,
    ...(job.startedAt && job.completedAt ? { durationMs: job.completedAt - job.startedAt } : {}),
    ...(job.message ? (job.status === 'error' ? { logTail: job.message } : { note: job.message }) : {}),
    // A new command waits for the user's yes in the app (T37); no call here can give it.
    ...(job.status === 'queued' && job.approvalAskedAt !== undefined ? { waitReason: 'approval', note: APPROVAL_NOTE } : {}),
  };
}

export function doorJob(job: RenderQueueJob): DoorJob {
  return {
    id: job.id,
    state: job.status,
    progress: Math.round(job.progress ?? 0),
    source: job.source ?? 'tsx-creator',
    ...(job.callerName ? { callerName: job.callerName } : {}),
    compositionId: job.compositionId,
    fileName: job.fileName,
    outputFile: path.basename(job.outputPath),
    ...(job.status === 'done' ? { download: downloadAddress(job.id) } : {}),
    codec: job.codec,
    ...(job.fileSize !== undefined ? { fileSize: job.fileSize } : {}),
    ...(job.error ? { error: job.error } : {}),
    ...(job.waitReason ? { waitReason: job.waitReason } : {}),
    createdAt: job.createdAt,
    ...(job.startedAt ? { startedAt: job.startedAt } : {}),
    ...(job.completedAt ? { completedAt: job.completedAt } : {}),
    ...commandFields(job),
  };
}
