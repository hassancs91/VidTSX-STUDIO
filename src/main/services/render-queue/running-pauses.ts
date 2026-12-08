// Which running renders are paused, and why (T20): by the user, or by a Start
// now job (`by` = that job's id) that resumes them when it ends. Also spots a
// pause casualty: a render that fails while paused or just after a resume is
// most likely Remotion's frame timeout (it keeps counting while the processes
// are suspended), so it goes back to waiting once instead of failing
// (pause-spike.md condition 2). The scheduler owns the rules about who may be
// paused; this class keeps the state and calls the engine.

import type { RenderQueueJob } from '../../../shared/ipc/types';

/** A failure this soon after a resume counts as a pause casualty. */
export const CASUALTY_WINDOW_MS = 30_000;

export interface PauseEngine {
  pauseEngine(id: string): Promise<void>;
  resumeEngine(id: string): Promise<void>;
}

export class RunningPauses {
  /** Paused job id -> the Start now job that paused it (undefined: the user). */
  private readonly paused = new Map<string, string | undefined>();
  private readonly resumedAt = new Map<string, number>();
  /** Jobs already put back once as a pause casualty. */
  private readonly retried = new Set<string>();
  /** Bumped by every Pause / Resume of a job, so an older step's failure
   *  never undoes a newer step's mark (T106). */
  private readonly steps = new Map<string, number>();

  private nextStep(id: string): number {
    const n = (this.steps.get(id) ?? 0) + 1;
    this.steps.set(id, n);
    return n;
  }

  constructor(
    private readonly engine: PauseEngine | undefined,
    private readonly now: () => number,
  ) {}

  /** False when this app has no way to pause a running render. */
  get available(): boolean {
    return this.engine !== undefined;
  }

  isPaused(id: string): boolean {
    return this.paused.has(id);
  }

  /** How many of these jobs are paused (core share counts only the others). */
  countAmong(ids: string[]): number {
    return ids.filter((id) => this.paused.has(id)).length;
  }

  ids(): string[] {
    return [...this.paused.keys()];
  }

  /** Jobs a Start now job paused. */
  pausedBy(forcedId: string): string[] {
    return [...this.paused].filter(([, by]) => by === forcedId).map(([id]) => id);
  }

  view(job: RenderQueueJob): RenderQueueJob {
    return job.status === 'rendering' && this.paused.has(job.id) ? { ...job, runPaused: true } : job;
  }

  /** Mark paused at once (the screen and the core share see it), then
   *  suspend. A failed suspend unmarks it and rethrows, unless a newer
   *  Pause or Resume of the job came since (that step owns the mark). */
  async pause(id: string, by?: string): Promise<void> {
    if (!this.engine) throw new Error('Pausing a running render is not available.');
    if (this.paused.has(id)) return;
    this.paused.set(id, by);
    const step = this.nextStep(id);
    try {
      await this.engine.pauseEngine(id);
    } catch (err) {
      if (this.steps.get(id) === step) this.paused.delete(id);
      throw err;
    }
  }

  async resume(id: string): Promise<void> {
    if (!this.engine || !this.paused.has(id)) return;
    this.nextStep(id);
    this.paused.delete(id);
    this.resumedAt.set(id, this.now());
    await this.engine.resumeEngine(id);
  }

  /** A failed render: true (once per job) when it failed while paused or
   *  within CASUALTY_WINDOW_MS of a resume. */
  takeCasualty(id: string): boolean {
    if (this.retried.has(id)) return false;
    const at = this.resumedAt.get(id);
    const hit = this.paused.has(id) || (at !== undefined && this.now() - at <= CASUALTY_WINDOW_MS);
    if (hit) this.retried.add(id);
    return hit;
  }

  /** The job ended for good: forget it (a casualty retry keeps its mark). */
  forget(id: string, keepRetryMark = false): void {
    this.paused.delete(id);
    this.resumedAt.delete(id);
    this.steps.delete(id);
    if (!keepRetryMark) this.retried.delete(id);
  }
}
