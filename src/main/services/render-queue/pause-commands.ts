// Pause and Resume of running renders (T20), as the scheduler offers them:
// who may be paused, Start now pausing the other heavy renders and resuming
// them when it ends, and resuming before a cancel or a quit (a suspended
// render cannot hear either, and must never be left suspended).

import type { JobStoreLike, QueueActionResult, SchedulerDeps } from './scheduler-deps';
import type { RunningSlots } from './run-slots';
import { RunningPauses } from './running-pauses';
import { NOT_FOUND } from './retry-job';
import { startingShare } from './core-share';
import type { QueueLimits } from './queue-limits';

export interface PauseCommandTargets {
  store: Pick<JobStoreLike, 'get'>;
  running: RunningSlots;
  log?: SchedulerDeps['log'];
  cancelEngine(id: string): boolean;
  changed(): void;
}

export class PauseCommands {
  readonly pauses: RunningPauses;

  constructor(
    private readonly t: PauseCommandTargets,
    deps: Pick<SchedulerDeps, 'pauseEngine' | 'resumeEngine' | 'now'>,
  ) {
    const { pauseEngine, resumeEngine } = deps;
    this.pauses = new RunningPauses(pauseEngine && resumeEngine ? { pauseEngine, resumeEngine } : undefined, deps.now);
  }

  /** Running heavy renders that are not being cancelled. */
  runningHeavy(): string[] {
    return this.t.running.ids().filter((id) => {
      const slot = this.t.running.get(id);
      return slot?.lane === 'heavy' && !slot.cancelled;
    });
  }

  /** Running heavy renders that are not paused (the core share counts these). */
  activeHeavyCount(): number {
    const heavy = this.runningHeavy();
    return heavy.length - this.pauses.countAmong(heavy);
  }

  /** The core share of heavy render `id`, starting now (T108). The others it
   *  runs beside count with their own shares, a user-paused one too (it can
   *  resume while this one runs); the ones a Start now job paused for itself
   *  do not (they resume only when it ends). */
  shareFor(id: string, totalCores: number, limits: QueueLimits, forced: boolean): number {
    const pausedForIt = new Set(this.pauses.pausedBy(id));
    const others = this.runningHeavy().filter((other) => other !== id && !pausedForIt.has(other));
    return startingShare({
      totalCores,
      coresFree: limits.coresFree,
      heavyLimit: limits.heavyAtOnce,
      running: others.length + 1,
      otherShares: others.map((other) => this.t.running.get(other)?.coreShare ?? 0),
      forced,
    });
  }

  /** The user pauses a running render: its processes are suspended, so it
   *  uses no CPU and keeps its place; Resume goes on from the same frame. */
  async pause(id: string): Promise<QueueActionResult> {
    const job = this.t.store.get(id);
    if (!job) return { success: false, error: NOT_FOUND };
    const slot = this.t.running.get(id);
    if (job.status !== 'rendering' || !slot || slot.cancelled) return { success: false, error: 'Only a render that is running can be paused.' };
    if (slot.lane !== 'heavy') return { success: false, error: 'A single frame cannot be paused; it is done in a moment.' };
    if (!this.pauses.available) return { success: false, error: 'Pausing a running render is not available here. You can pause the queue instead.' };
    if (this.pauses.isPaused(id)) return { success: true };
    try {
      const pausing = this.pauses.pause(id);
      this.t.changed();
      await pausing;
    } catch (err) {
      this.t.log?.error('Could not pause a running render', err, { jobId: id });
      this.t.changed();
      return { success: false, error: 'Could not pause this render. It keeps running. See the log for details.' };
    }
    this.t.log?.info('Render job paused by the user', { jobId: id });
    return { success: true };
  }

  async resume(id: string): Promise<QueueActionResult> {
    if (!this.t.store.get(id)) return { success: false, error: NOT_FOUND };
    if (!this.pauses.isPaused(id)) return { success: true };
    try {
      await this.resumeAndShow(id);
    } catch {
      return { success: false, error: 'Could not resume this render. See the log for details.' };
    }
    this.t.log?.info('Render job resumed by the user', { jobId: id });
    return { success: true };
  }

  /** Start now: pause the other running heavy renders for `forcedId`.
   *  Marks them at once (so the forced job's core share sees it). */
  pauseOthersFor(forcedId: string): number {
    if (!this.pauses.available) return 0;
    const others = this.runningHeavy().filter((id) => id !== forcedId && !this.pauses.isPaused(id));
    for (const other of others) void this.pauseFor(other, forcedId);
    return others.length;
  }

  /** A job ended: the renders it paused go on. */
  resumePausedBy(endedId: string): void {
    for (const other of this.pauses.pausedBy(endedId)) {
      void (async () => {
        try {
          await this.resumeAndShow(other);
          this.t.log?.info('Render job resumed after the Start now render ended', { jobId: other, by: endedId });
        } catch {
          // Logged by resumeAndShow.
        }
      })();
    }
  }

  /** Cancel a running render, resuming it first when it is paused. */
  cancelRunning(id: string): void {
    if (!this.pauses.isPaused(id)) {
      this.t.cancelEngine(id);
      return;
    }
    void (async () => {
      try {
        await this.pauses.resume(id);
      } catch (err) {
        this.t.log?.error('Could not resume a paused render before cancelling it', err, { jobId: id });
      }
      this.t.cancelEngine(id);
    })();
  }

  /** Before a quit: resume every paused render. */
  async resumeAll(): Promise<void> {
    await Promise.all(
      this.pauses.ids().map(async (id) => {
        try {
          await this.pauses.resume(id);
        } catch (err) {
          this.t.log?.error('Could not resume a paused render for the quit', err, { jobId: id });
        }
      }),
    );
  }

  private async pauseFor(id: string, by: string): Promise<void> {
    try {
      await this.pauses.pause(id, by);
      this.t.log?.info('Render job paused for a Start now render', { jobId: id, by });
    } catch (err) {
      this.t.log?.error('Could not pause a render for a Start now render', err, { jobId: id, by });
      this.t.changed();
    }
  }

  private async resumeAndShow(id: string): Promise<void> {
    try {
      await this.pauses.resume(id);
    } catch (err) {
      this.t.log?.error('Could not resume a paused render', err, { jobId: id });
      throw err;
    } finally {
      this.t.changed();
    }
  }
}
