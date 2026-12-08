// What the door shows of a queue job (T29): enough to follow it, nothing
// internal (no bundle URLs, no props).

import path from 'path';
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
  codec: string;
  fileSize?: number;
  error?: string;
  waitReason?: string;
  createdAt: number;
  startedAt?: number;
  completedAt?: number;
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
    codec: job.codec,
    ...(job.fileSize !== undefined ? { fileSize: job.fileSize } : {}),
    ...(job.error ? { error: job.error } : {}),
    ...(job.waitReason ? { waitReason: job.waitReason } : {}),
    createdAt: job.createdAt,
    ...(job.startedAt ? { startedAt: job.startedAt } : {}),
    ...(job.completedAt ? { completedAt: job.completedAt } : {}),
  };
}
