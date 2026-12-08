// The render queue's scheduler (release-1.6 PLAN step 1). It owns the job list,
// decides what starts, runs one render at a time and tells every window what
// changed. Windows only submit and send commands; nothing is scheduled there.
//
// Pure apart from its deps, so every rule here is tested without Electron.

import type { RenderJobPriority, RenderQueueJob } from '../../../shared/ipc/types';
import type { RenderJobOutcome, RenderJobSink } from './run-render-job';
import { isFinishedStatus } from './job-store';
import { DEFAULT_QUEUE_LIMITS, type QueueLimits } from './queue-limits';
import { LiveProgressBook } from './live-progress';
import { nextToStart } from './job-order';
import { moveJob, setJobPriority, type OrderingResult } from './queue-ordering';
import { cancelledRecord, putBackRecord } from './job-records';
import { recordEnding } from './job-ending';
import { forceDecision } from './force-rules';
import { RunningSlots, type RunSlotState } from './run-slots';
import { LANES, laneLimit, laneOf } from './job-lane';
import { jobSink } from './job-sink';
import { DiskGuard } from './disk-guard';
import { WaitReasons } from './wait-reasons';
import { PauseCommands } from './pause-commands';
import { NOT_FOUND, retryJob } from './retry-job';
import type { SchedulerDeps, RunSlot, QueueActionResult } from './scheduler-deps';
export type { JobStoreLike, SchedulerDeps, RunSlot, QueueActionResult } from './scheduler-deps';

/** How often jobs held by a nearly full drive look again (T16). */
export const DISK_RECHECK_MS = 10_000;

const defaultLater = (fn: () => void, ms: number): void => void setTimeout(fn, ms).unref?.();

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
  private readonly pausing: PauseCommands;

  constructor(private readonly deps: SchedulerDeps) {
    this.disk = deps.freeSpace ? new DiskGuard(deps.freeSpace, deps.log) : null;
    this.waits.paused = deps.pauseStore?.read() ?? false;
    const targets = { store: deps.store, running: this.running, log: deps.log, cancelEngine: deps.cancelEngine, changed: () => this.changed() };
    this.pausing = new PauseCommands(targets, deps);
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
    // The drive is read afresh: it may have filled since the last look (T109).
    const heldDrive = this.disk?.heldJobs([job], (this.deps.limits?.() ?? DEFAULT_QUEUE_LIMITS).diskFloorGb).get(id);
    const decision = forceDecision(this.view(job), heldDrive, this.running.has(id));
    if (decision.kind === 'refuse') return { success: false, error: decision.error };
    if (decision.kind === 'start') {
      // A forced render runs alone: the other heavy renders pause until it ends (T20).
      const pausedOthers = laneOf(job) === 'heavy' ? this.pausing.pauseOthersFor(id) : 0;
      this.deps.log?.info('Render job started now by the user', { jobId: id, running: this.running.size, paused: this.paused, pausedOthers });
      this.start(job, this.deps.limits?.() ?? DEFAULT_QUEUE_LIMITS, true);
    }
    return { success: true };
  }

  /** Pause / resume a running render (T20, pause-commands.ts). */
  pauseJob(id: string): Promise<QueueActionResult> {
    return this.pausing.pause(id);
  }

  resumeJob(id: string): Promise<QueueActionResult> {
    return this.pausing.resume(id);
  }

  /** Every job, with live progress folded into rendering rows (main only). */
  list(): RenderQueueJob[] {
    return this.deps.store.list().map((job) => this.view(job));
  }

  /** One job's row as the screen sees it, or null when it is gone. */
  get(id: string): RenderQueueJob | null {
    return ((job) => (job ? this.view(job) : null))(this.deps.store.get(id));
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

  /** Change a waiting job's row (a command's approval answered or timed out,
   *  T37), then start what may start. False when the job is not waiting. */
  amendWaiting(id: string, change: (job: RenderQueueJob) => RenderQueueJob): boolean {
    const job = this.deps.store.get(id);
    if (!job || job.status !== 'queued' || this.running.has(id)) return false;
    this.deps.store.put(change(job));
    this.changed();
    this.pump();
    return true;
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
    return this.pausing.pauses.view(this.waits.view(this.live.withLive(job)));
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
      // A suspended render cannot hear its cancel: resume it first (T20).
      this.pausing.cancelRunning(id);
    }
    this.deps.log?.info('Render job cancelled', { jobId: id, wasRunning: Boolean(slot) });
    this.changed();
    return { success: true };
  }

  /** Try a failed or cancelled job again as a fresh attempt (T99, retry-job.ts). */
  async retry(id: string): Promise<QueueActionResult> {
    const { store, freshOutputPath, retryNeedsApproval, now } = this.deps;
    const result = await retryJob({ store, freshOutputPath, needsApproval: retryNeedsApproval, now, retrying: this.retrying, isRunning: (j) => this.running.has(j) }, id);
    if (result.success) {
      this.changed();
      this.pump();
    }
    return result;
  }

  /** Remove finished rows. Their output files stay where they are. */
  clearFinished(): number {
    const removed = this.deps.store.clearFinished();
    if (removed > 0) this.changed();
    return removed;
  }

  /** A normal quit (T98): running renders go back to waiting WITHOUT counting a
   *  close (only a crash leaves "rendering" for recoverAfterRestart). Resolves when the engines end. */
  async stopForQuit(): Promise<number> {
    this.stopping = true;
    const ids = this.running.ids();
    for (const id of ids) {
      const job = this.deps.store.get(id);
      if (job) this.deps.store.put(putBackRecord(job));
      const slot = this.running.get(id);
      if (slot) slot.cancelled = true;
    }
    // A suspended render cannot hear its cancel: resume every paused one first (T20).
    if (this.pausing.pauses.ids().length > 0) await this.pausing.resumeAll();
    for (const id of ids) this.deps.cancelEngine(id);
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

  private start(job: RenderQueueJob, limits: QueueLimits, forced = false): void {
    const started: RenderQueueJob = { ...job, status: 'rendering', startedAt: this.deps.now(), error: undefined };
    this.deps.store.put(started);
    this.live.begin(job.id);
    const lane = laneOf(job);
    const slot: RunSlotState = { lane, cancelled: false, done: Promise.resolve() };
    this.running.set(job.id, slot);
    // Heavy renders share the cores; a still renders one frame and takes none.
    const total = this.deps.totalCores;
    const share = total && lane === 'heavy' ? this.pausing.shareFor(job.id, total, limits, forced) : undefined;
    slot.coreShare = share;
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
    // Renders this one paused by Start now go on (T20).
    this.pausing.resumePausedBy(job.id);
    if (!outcome.success && !slot.cancelled && !this.stopping && this.pausing.pauses.takeCasualty(job.id)) this.putBackCasualty(job.id, outcome);
    else {
      this.pausing.pauses.forget(job.id);
      this.finish(job.id, outcome);
    }
    this.pump();
  }

  /** Failed while paused or just after a resume: most likely Remotion's frame
   *  timeout, which counted through the pause. Back to waiting, once (T20). */
  private putBackCasualty(id: string, outcome: RenderJobOutcome): void {
    this.live.end(id);
    this.pausing.pauses.forget(id, true);
    const job = this.deps.store.get(id);
    if (job) this.deps.store.put(putBackRecord(job));
    this.deps.log?.info('Render failed right after a pause; put back to waiting to run again', { jobId: id, error: outcome.error });
    this.changed();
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
