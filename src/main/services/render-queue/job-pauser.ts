// Pauses one running queue job's processes and resumes them (T20). Knows the
// processes each job started (reported by job-context's spawn tracking) and
// which of them it suspended, so a resume undoes exactly what the pause did.
// A process a paused job starts is suspended at once. Steps for one job run
// in order, so a quick Pause then Resume never interleave.

import type { ProcessSuspender } from './process-suspend';

export interface JobPauserLog {
  info(msg: string, meta?: Record<string, unknown>): void;
  error(msg: string, error?: unknown, meta?: Record<string, unknown>): void;
}

export interface JobPauser {
  /** A process started by this job (from the spawn tracking). */
  noteSpawn(jobId: string, pid: number): void;
  /** That process ended: its id may now belong to another program (T107). */
  noteExit(jobId: string, pid: number): void;
  /** Suspend the job's processes. Throws when that failed (nothing stays suspended). */
  pause(jobId: string): Promise<void>;
  /** Resume what the pause suspended. */
  resume(jobId: string): Promise<void>;
  /** The job ended: forget its processes. */
  forget(jobId: string): void;
  isPaused(jobId: string): boolean;
}

export interface JobPauserOptions {
  suspender: ProcessSuspender;
  /** Told when a job's paused state changes (the stall guard's hold). */
  onHeld?(jobId: string, held: boolean): void;
  log?: JobPauserLog;
}

interface JobState {
  roots: Set<number>;
  suspended: Set<number>;
  paused: boolean;
  chain: Promise<void>;
}

export function createJobPauser(opts: JobPauserOptions): JobPauser {
  const jobs = new Map<string, JobState>();
  const stateOf = (jobId: string): JobState => {
    let s = jobs.get(jobId);
    if (!s) {
      s = { roots: new Set(), suspended: new Set(), paused: false, chain: Promise.resolve() };
      jobs.set(jobId, s);
    }
    return s;
  };
  /** Run one step after the job's earlier steps; the chain never rejects. */
  const step = (s: JobState, fn: () => Promise<void>): Promise<void> => {
    const next = s.chain.then(fn);
    s.chain = next.catch(() => undefined);
    return next;
  };
  const suspendMore = async (jobId: string, s: JobState): Promise<number[]> => {
    const now = await opts.suspender.suspendTrees([...s.roots], s.suspended);
    for (const pid of now) s.suspended.add(pid);
    return now;
  };

  return {
    noteSpawn(jobId, pid) {
      const s = stateOf(jobId);
      s.roots.add(pid);
      if (!s.paused) return;
      void step(s, async () => {
        if (!s.paused) return;
        try {
          const now = await suspendMore(jobId, s);
          if (now.length > 0) opts.log?.info('Process started by a paused render suspended', { jobId, pids: now });
        } catch (err) {
          opts.log?.error('Could not suspend a process started by a paused render', err, { jobId, pid });
        }
      });
    },

    noteExit(jobId, pid) {
      const s = jobs.get(jobId);
      if (!s) return;
      s.roots.delete(pid);
      s.suspended.delete(pid);
    },

    pause(jobId) {
      const s = stateOf(jobId);
      return step(s, async () => {
        if (s.paused) return;
        s.paused = true;
        opts.onHeld?.(jobId, true);
        try {
          const now = await suspendMore(jobId, s);
          opts.log?.info('Render processes suspended', { jobId, pids: now });
        } catch (err) {
          // Undo whatever part of the pause went through. A failed call never
          // says which pids it reached, so the job's own processes are resumed
          // too (resuming a process that runs changes nothing). T105.
          s.paused = false;
          opts.onHeld?.(jobId, false);
          const back = [...new Set([...s.suspended, ...s.roots])];
          s.suspended.clear();
          await opts.suspender.resume(back).catch(() => undefined);
          throw err;
        }
      });
    },

    resume(jobId) {
      const s = jobs.get(jobId);
      if (!s) return Promise.resolve();
      return step(s, async () => {
        if (!s.paused) return;
        const pids = [...s.suspended];
        s.suspended.clear();
        s.paused = false;
        try {
          await opts.suspender.resume(pids);
          opts.log?.info('Render processes resumed', { jobId, pids });
        } finally {
          opts.onHeld?.(jobId, false);
        }
      });
    },

    forget(jobId) {
      const s = jobs.get(jobId);
      if (s?.paused || (s && s.suspended.size > 0)) {
        // Never leave a process suspended behind an ended job.
        const pids = [...s.suspended];
        void opts.suspender.resume(pids).catch(() => undefined);
        opts.onHeld?.(jobId, false);
      }
      jobs.delete(jobId);
    },

    isPaused(jobId) {
      return jobs.get(jobId)?.paused ?? false;
    },
  };
}
