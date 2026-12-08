// The output file of a finished job (T33, T137), shared by GET
// /v1/renders/:id/file and the MCP download tool. The job is found by its id
// only; the file is the one the box wrote for it (job.outputPath), never a
// path from the caller. Not finished: 409. File gone from disk: 410.

import fs from 'fs/promises';
import type { RenderQueueJob } from '../../../shared/ipc/types';

export type FinishedFile =
  | { ok: true; file: string; size: number }
  | { ok: false; status: 409 | 410; error: string };

/** The door address that serves a finished job's file (same host, port and token as /mcp). */
export function downloadAddress(jobId: string): string {
  return `/v1/renders/${encodeURIComponent(jobId)}/file`;
}

export async function finishedFile(job: RenderQueueJob): Promise<FinishedFile> {
  if (job.status !== 'done') {
    return { ok: false, status: 409, error: `This job has not finished (it is ${job.status}), so there is no file to download yet.` };
  }
  try {
    const stat = await fs.stat(job.outputPath);
    if (stat.isFile()) return { ok: true, file: job.outputPath, size: stat.size };
  } catch {
    // Treated as gone below.
  }
  return { ok: false, status: 410, error: 'The rendered file is no longer on this computer (it was moved or deleted).' };
}
