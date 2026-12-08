// The render queue's scheduler (release-1.6 PLAN step 1). It owns the job list,
// decides what starts, runs one render at a time and tells every window what
// changed. Windows only submit and send commands; nothing is scheduled there.
//
// Pure apart from its deps, so every rule here is tested without Electron.

import type { RenderJobPriority, RenderQueueJob } from '../../../shared/ipc/types';
import type { RenderJobOutcome, RenderJobSink } from './run-render-job';
import { isFinishedStatus } from './job-store';
import { DEFAULT_QUEUE_LIMITS, type QueueLimits } from './queue-limits';
import { coreShare } from './core-share';
import { LiveProgressBook } from './live-progress';
import { nextToStart } from './job-order';
import { moveJob, setJobPriority, type OrderingResult } from './queue-ordering';
import { cancelledRecord, putBackRecord, retriedRecord } from './job-records';
import { recordEnding } from './job-ending';
import { forceDecision } from './force-rules';
import { RunningSlots } from './run-slots';
import { LANES, laneLimit, laneOf } from './job-lane';
import { jobSink } from './job-sink';
import { DiskGuard } from './disk-guard';
import { WaitReasons } from './wait-reasons';
import type { SchedulerDeps, RunSlot } from './scheduler-deps';
export type { JobStoreLike, SchedulerDeps, RunSlot } from './scheduler-deps';

export interface QueueActionResult {
  success: boolean;
  error?: string;
}

const NOT_FOUND = 'This render is no longer in the queue.';
/** How often jobs held by a nearly full drive look again (T16). */
export const DISK_RECHECK_MS = 10_000;

function defaultLater(fn: () => void, ms: number): void {
  setTimeout(fn, ms).unref?.();
}

export class RenderQueueScheduler {
  private readonly running = new RunningSlots();
  private readonly live = new LiveProgressBook();
  /** Rows whose Retry is between its check and its write. */
  private readonly retrying = new Set<string>();
  /** Set by a normal quit: nothing starts and no ending is recorded (T98). */
  private stopping = false;
  private readonly waits = new WaitReasons();
  private readonly disk: DiskGuard | null;
  private recheckPending = false;

  constructor(private readonly deps: SchedulerDeps) {
    this.disk = deps.freeSpace ? new DiskGuard(deps.freeSpace, deps.log) : null;
    this.waits.paused = deps.pauseStore?.read() ?? false;
  }

  /** True while the queue is paused: nothing new starts (T18). */
  get paused(): boolean {
    return this.waits.paused;
  }

  /** Pause or resume the whole queue (T18, D7). A pause lets running jobs
   *  finish; a resume starts the next jobs at once. Saved, so it survives a restart. */
  setPaused(paused: boolean): QueueActionResult {
    if (paused === this.waits.paused) return { success: true };
    this.deps.pauseStore?.save(paused);
    this.waits.paused = paused;
    this.deps.log?.info(paused ? 'Render queue paused' : 'Render queue resumed', { running: this.running.size });
    this.changed();
    if (!paused) this.pump();
    return { success: true };
  }

  /** Start now (T19, D6): a waiting job starts at once, over its lane's
   *  limit and while the queue is paused. Running or finished: nothing
   *  happens. Only the in-app IPC handler calls this (no door, no agent). */
  startNow(id: string): QueueActionResult {
    const job = this.deps.store.get(id);
    if (!job) return { success: false, error: NOT_FOUND };
    if (this.stopping) return { success: false, error: 'The app is closing, so no render can start now.' };
    const decision = forceDecision(this.view(job), this.waits.diskDriveOf(id), this.running.has(id));
    if (decision.kind === 'refuse') return { success: false, error: decision.error };
    if (decision.kind === 'start') {
      this.deps.log?.info('Render job started now by the user', { jobId: id, running: this.running.size, paused: this.paused });
      this.start(job, this.deps.limits?.() ?? DEFAULT_QUEUE_LIMITS);
    }
    return { success: true };
  }

  /** Every job, with live progress folded into rendering rows (main only;
   *  windows read pages). */
  list(): RenderQueueJob[] {
    return this.deps.store.list().map((job) => this.view(job));
  }

  /** One page in screen order, with the whole queue's row count. */
  page(offset: number, limit: number): { jobs: RenderQueueJob[]; total: number; paused: boolean } {
    return { jobs: this.deps.store.page(offset, limit).map((job) => this.view(job)), total: this.deps.store.count(), paused: this.paused };
  }

  /** Move a waiting job up or down inside its priority level (T17). */
  move(id: string, direction: 'up' | 'down'): QueueActionResult {
    return this.ordered(moveJob(this.deps.store, id, direction), 'Render job moved', { jobId: id, direction });
  }

  /** Give a waiting job another priority level (T17). */
  setPriority(id: string, priority: RenderJobPriority): QueueActionResult {
    return this.ordered(setJobPriority(this.deps.store, id, priority), 'Render job priority changed', { jobId: id, priority });
  }

  private ordered(result: OrderingResult, event: string, meta: Record<string, unknown>): QueueActionResult {
    if (result === 'missing') return { success: false, error: NOT_FOUND };
    if (result === 'changed') {
      this.deps.log?.info(event, meta);
      this.changed();
    }
    return { success: true };
  }

  /** A row as the screen sees it: live progress, and why a waiting job waits. */
  private view(job: RenderQueueJob): RenderQueueJob {
    return this.waits.view(this.live.withLive(job));
  }

  /** Add a job (already validated, with its id and output path) and start it if the queue is idle. */
  submit(job: RenderQueueJob): RenderQueueJob {
    this.deps.store.put(job);
    this.deps.log?.info('Render job queued', { jobId: job.id, compositionId: job.compositionId, source: job.source });
    this.changed();
    this.pump();
    return job;
  }

  cancel(id: string): QueueActionResult {
    const job = this.deps.store.get(id);
    if (!job) return { success: false, error: NOT_FOUND };
    if (isFinishedStatus(job.status)) {
      return { success: false, error: 'This render already finished, so there is nothing to cancel.' };
    }
    this.deps.store.put(cancelledRecord(job, this.live.get(id), this.deps.now()));
    const slot = this.running.get(id);
    if (slot) {
      slot.cancelled = true;
      this.deps.cancelEngine(id);
    }
    this.deps.log?.info('Render job cancelled', { jobId: id, wasRunning: Boolean(slot) });
    this.changed();
    return { success: true };
  }

  /** Try a failed or cancelled job again as a fresh attempt (T99): its
   *  restart count starts at 0, and a second Retry of a row already waiting
   *  or rendering (a double click) is refused and changes nothing. */
  async retry(id: string): Promise<QueueActionResult> {
    const refused = this.retryRefusal(id);
    if (refused) return refused;
    this.retrying.add(id);
    let outputPath: string;
    try {
      outputPath = await this.deps.freshOutputPath(this.deps.store.get(id) as RenderQueueJob);
    } finally {
      this.retrying.delete(id);
    }
    // Read again after the wait: the row may have been cleared meanwhile.
    const job = this.deps.store.get(id);
    if (!job) return { success: false, error: NOT_FOUND };
    this.deps.store.put(retriedRecord(job, outputPath));
    this.changed();
    this.pump();
    return { success: true };
  }

  private retryRefusal(id: string): QueueActionResult | null {
    const job = this.deps.store.get(id);
    if (!job) return { success: false, error: NOT_FOUND };
    if (this.retrying.has(id) || (job.status !== 'error' && job.status !== 'cancelled')) {
      return { success: false, error: 'Only a failed or cancelled render can be tried again.' };
    }
    if (this.running.has(id)) return { success: false, error: 'This render is still stopping. Try again in a moment.' };
    return null;
  }

  /** Remove finished rows. Their output files stay where they are. */
  clearFinished(): number {
    const removed = this.deps.store.clearFinished();
    if (removed > 0) this.changed();
    return removed;
  }

  /**
   * A normal quit (T98): stop every running render and put it back to waiting
   * WITHOUT counting a close, so it runs again from the start at the next
   * launch. Only a crash or a kill leaves a row at "rendering" for
   * `recoverAfterRestart` to count. Resolves when the engines have ended.
   */
  async stopForQuit(): Promise<number> {
    this.stopping = true;
    const ids = this.running.ids();
    for (const id of ids) {
      const job = this.deps.store.get(id);
      if (job) this.deps.store.put(putBackRecord(job));
      const slot = this.running.get(id);
      if (slot) slot.cancelled = true;
      this.deps.cancelEngine(id);
    }
    if (ids.length > 0) this.deps.log?.info('Render jobs put back to waiting for the quit', { jobs: ids.length });
    await this.idle();
    return ids.length;
  }

  /** Start waiting jobs while their lane has room (heavy renders, and light
   *  stills / probes beside them, T15). Synchronous, so two callers at once
   *  can never both take the last free place. */
  pump(): void {
    const limits = this.deps.limits?.() ?? DEFAULT_QUEUE_LIMITS;
    // A job whose drive is under the floor waits; jobs on other drives go on (T16).
    const held = this.disk && !this.stopping ? this.disk.heldJobs(this.deps.store.list(), limits.diskFloorGb) : new Map<string, string>();
    // A paused queue starts nothing, light jobs included (T18).
    for (const lane of this.paused ? [] : LANES) {
      while (!this.stopping && this.running.count(lane) < laneLimit(limits, lane)) {
        const next = nextToStart(this.deps.store.list().filter((j) => laneOf(j) === lane && !held.has(j.id)));
        if (!next) break;
        this.start(next, limits);
      }
    }
    if (this.waits.setDiskHolds(held)) this.changed();
    if (held.size > 0) this.recheckLater();
  }

  /** Held jobs look again on their own, so freed space starts them without a click. */
  private recheckLater(): void {
    if (this.recheckPending || this.stopping) return;
    this.recheckPending = true;
    (this.deps.later ?? defaultLater)(() => {
      this.recheckPending = false;
      this.pump();
    }, DISK_RECHECK_MS);
  }

  /** Resolves when every running job has ended (tests, shutdown). */
  async idle(): Promise<void> {
    while (this.running.size > 0) {
      await Promise.all(this.running.values().map((s) => s.done));
    }
  }

  private start(job: RenderQueueJob, limits: QueueLimits): void {
    const started: RenderQueueJob = { ...job, status: 'rendering', startedAt: this.deps.now(), error: undefined };
    this.deps.store.put(started);
    this.live.begin(job.id);
    const lane = laneOf(job);
    const slot = { lane, cancelled: false, done: Promise.resolve() };
    this.running.set(job.id, slot);
    // Heavy renders share the cores; a still renders one frame and takes none.
    const total = this.deps.totalCores;
    const share = total && lane === 'heavy' ? coreShare(total, limits.coresFree, this.running.count('heavy')) : undefined;
    this.deps.log?.info('Render job started', { jobId: job.id, lane, coreShare: share, running: this.running.size });
    this.deps.onRunningCount?.(this.running.size);
    this.changed();
    slot.done = this.execute(started, slot, { coreShare: share });
  }

  private async execute(job: RenderQueueJob, slot: { cancelled: boolean }, runSlot: RunSlot): Promise<void> {
    let outcome: RenderJobOutcome;
    try {
      outcome = await this.deps.run(job, this.sinkFor(job.id), () => slot.cancelled, runSlot);
    } catch (err) {
      outcome = { success: false, error: err instanceof Error ? err.message : String(err) };
    }
    this.running.delete(job.id);
    this.deps.onRunningCount?.(this.running.size);
    this.finish(job.id, outcome);
    this.pump();
  }

  private finish(id: string, outcome: RenderJobOutcome): void {
    const last = this.live.end(id);
    if (this.stopping) return; // Put back to waiting by stopForQuit.
    recordEnding(this.deps, id, outcome, last);
    this.changed();
  }

  private sinkFor(jobId: string): RenderJobSink {
    return jobSink(jobId, { live: this.live, store: this.deps.store, emit: this.deps.emit, changed: () => this.changed() });
  }

  private changed(): void {
    this.deps.emit.changed(this.list(), { paused: this.paused });
  }
}
