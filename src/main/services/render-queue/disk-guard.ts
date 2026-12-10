// Renders wait when their output drive is nearly full (release-1.6 PLAN step
// 2, T16). Before a job starts, the free space on the drive it writes to is
// compared with the floor from Settings › Render queue. Each drive is read at
// most once per look, so a long queue costs one read per drive. A drive whose
// free space cannot be read never holds a job back: the job starts and the
// failure is logged (once, until the drive reads again).

import path from 'path';
import type { RenderQueueJob } from '../../../shared/ipc/types';

/** Free bytes on a drive ('D:', '/', '\\server\share'), or null when unreadable. */
export type FreeSpaceReader = (drive: string) => number | null;

export interface DiskGuardLog {
  error(msg: string, error?: unknown, meta?: Record<string, unknown>): void;
}

const GB = 1024 ** 3;

/** The drive an output path writes to: 'D:' for 'D:\out\a.mp4', '/' on macOS. */
export function driveOf(outputPath: string): string {
  const windowsLike = /^[a-zA-Z]:[\\/]/.test(outputPath) || /^[\\/]{2}[^\\/]/.test(outputPath);
  const root = (windowsLike ? path.win32 : path.posix).parse(outputPath).root;
  const trimmed = root.replace(/[\\/]+$/, '');
  if (!windowsLike) return root || '/';
  return /^[a-zA-Z]:$/.test(trimmed) ? trimmed.toUpperCase() : trimmed;
}

export class DiskGuard {
  private readonly unreadableLogged = new Set<string>();

  constructor(
    private readonly read: FreeSpaceReader,
    private readonly log?: DiskGuardLog,
  ) {}

  /**
   * The waiting jobs held back by a nearly full drive, each with that drive.
   * One look: each drive is read once, whatever the number of jobs on it.
   */
  heldJobs(jobs: readonly RenderQueueJob[], floorGb: number): Map<string, string> {
    const held = new Map<string, string>();
    if (!(floorGb > 0)) return held;
    const full = new Map<string, boolean>();
    for (const job of jobs) {
      if (job.status !== 'queued') continue;
      const drive = driveOf(job.outputPath);
      let isFull = full.get(drive);
      if (isFull === undefined) {
        isFull = this.isUnderFloor(drive, floorGb, job.id);
        full.set(drive, isFull);
      }
      if (isFull) held.set(job.id, drive);
    }
    return held;
  }

  private isUnderFloor(drive: string, floorGb: number, jobId: string): boolean {
    let free: number | null;
    try {
      free = this.read(drive);
    } catch (err) {
      this.logUnreadable(drive, jobId, err);
      return false;
    }
    if (free === null || !Number.isFinite(free)) {
      this.logUnreadable(drive, jobId, undefined);
      return false;
    }
    this.unreadableLogged.delete(drive);
    return free < floorGb * GB;
  }

  private logUnreadable(drive: string, jobId: string, err: unknown): void {
    if (this.unreadableLogged.has(drive)) return;
    this.unreadableLogged.add(drive);
    this.log?.error('Could not read the free space on a render output drive; starting without the check', err, { drive, jobId });
  }
}
