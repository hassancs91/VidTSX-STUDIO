// Which queue job the code running now belongs to (T20). Every queue job runs
// inside `runInJob(id, ...)`; Node carries that id through every await, so a
// process the job starts (Remotion's browser, compositor, ffmpeg) can be
// recorded under the job that started it, and a render's stall guard can ask
// whether its own job is paused. Several renders run at once, so "every
// render process below main" is not enough to pause just one of them.

import { AsyncLocalStorage } from 'async_hooks';
import childProcess from 'child_process';

const jobs = new AsyncLocalStorage<string>();
const held = new Set<string>();

/** Run fn as part of queue job `jobId` (the scheduler's run wrapper). */
export function runInJob<T>(jobId: string, fn: () => Promise<T>): Promise<T> {
  return jobs.run(jobId, fn);
}

/** The queue job the code running now belongs to, if any. */
export function currentJobId(): string | undefined {
  return jobs.getStore();
}

/** Mark a job paused (held) or running again. */
export function setJobHeld(jobId: string, isHeld: boolean): void {
  if (isHeld) held.add(jobId);
  else held.delete(jobId);
}

/** True while this job is paused: its stall guard stops its clock. */
export function isJobHeld(jobId: string | undefined): boolean {
  return jobId !== undefined && held.has(jobId);
}

type SpawnListener = (jobId: string, pid: number) => void;
let installed = false;

/**
 * Wrap `child_process.spawn` once, so every process started inside a job is
 * reported with that job's id. Remotion looks `spawn` up on the module at
 * each call (browser runner, compositor, ffmpeg), so the wrapper sees them.
 * Outside a job nothing changes. `onExit` hears when such a process ended,
 * so its id (which the OS may hand to another program) is dropped (T107).
 * Returns false when already installed.
 */
export function trackJobSpawns(onSpawn: SpawnListener, onExit?: SpawnListener): boolean {
  if (installed) return false;
  installed = true;
  const original = childProcess.spawn;
  const wrapped = function (this: unknown, ...args: unknown[]) {
    const child = (original as (...a: unknown[]) => ReturnType<typeof original>).apply(this, args);
    const jobId = jobs.getStore();
    if (jobId && typeof child.pid === 'number') {
      const pid = child.pid;
      try {
        onSpawn(jobId, pid);
      } catch {
        // A listener failure must never break the spawn itself.
      }
      if (onExit) {
        child.once('exit', () => {
          try {
            onExit(jobId, pid);
          } catch {
            // Same: never break the child's own exit handling.
          }
        });
      }
    }
    return child;
  };
  (childProcess as { spawn: unknown }).spawn = wrapped;
  return true;
}
