// The render queue's scheduler (release-1.6 PLAN step 1). It owns the job list,
// decides what starts, runs one render at a time and tells every window what
// changed. Windows only submit and send commands; nothing is scheduled there.
//
// Pure apart from its deps, so every rule here is tested without Electron.

import { plainRenderError } from './plain-render-error';
import type { RenderQueueJob } from '../../../shared/ipc/types';
import type { RenderJobOutcome, RenderJobSink } from './run-render-job';
import { isFinishedStatus } from './job-store';
import type { QueueEmitter } from './queue-emitter';
import { DEFAULT_QUEUE_LIMITS, type QueueLimits } from './queue-limits';
import { coreShare } from './core-share';
import { LiveProgressBook } from './live-progress';

export interface JobStoreLike {
  list(): RenderQueueJob[];
  get(id: string): RenderQueueJob | null;
  put(job: RenderQueueJob): void;
  clearFinished(): number;
}

export interface SchedulerDeps {
  store: JobStoreLike;
  emit: QueueEmitter;
  run(job: RenderQueueJob, sink: RenderJobSink, isCancelled: () => boolean, slot: RunSlot): Promise<RenderJobOutcome>;
  /** Settings › Render queue, read at every decision (default: one at a time). */
  limits?(): QueueLimits;
  /** Cores on this PC; without it no core share is given. */
  totalCores?: number;
  /** Told how many renders run whenever that changes (priority lowering). */
  onRunningCount?(count: number): void;
  /** Stop a running engine; false when nothing was running under that id. */
  cancelEngine(id: string): boolean;
  /** A fresh output path for a retried job. */
  freshOutputPath(job: RenderQueueJob): Promise<string>;
  /** Told once per job that finished successfully (render history). */
  onDone?(job: RenderQueueJob): void;
  now(): number;
  log?: { info(msg: string, meta?: Record<string, unknown>): void; error(msg: string, error?: unknown, meta?: Record<string, unknown>): void };
}

/** What the scheduler gives a starting render. */
export interface RunSlot {
  /** The most cores this render may use (its share of the cores left free). */
  coreShare?: number;
}

export interface QueueActionResult {
  success: boolean;
  error?: string;
}

const NOT_FOUND = 'This render is no longer in the queue.';

export class RenderQueueScheduler {
  private readonly running = new Map<string, { cancelled: boolean; done: Promise<void> }>();
  private readonly live = new LiveProgressBook();
  /** Rows whose Retry is between its check and its write. */
  private readonly retrying = new Set<string>();
  /** Set by a normal quit: nothing starts and no ending is recorded (T98). */
  private stopping = false;

  constructor(private readonly deps: SchedulerDeps) {}

  /** Every job, with live progress folded into rendering rows. */
  list(): RenderQueueJob[] {
    return this.deps.store.list().map((job) => this.live.withLive(job));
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
    const live = this.live.get(id);
    this.deps.store.put({
      ...job,
      status: 'cancelled',
      progress: live?.percent ?? job.progress,
      framesRendered: live?.framesRendered ?? job.framesRendered,
      totalFrames: live?.totalFrames ?? job.totalFrames,
      completedAt: this.deps.now(),
    });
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
    this.deps.store.put({
      ...job,
      status: 'queued',
      restarts: 0,
      progress: 0,
      framesRendered: 0,
      totalFrames: 0,
      error: undefined,
      message: undefined,
      reportPath: undefined,
      fileSize: undefined,
      startedAt: undefined,
      completedAt: undefined,
      outputPath,
    });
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
    const ids = [...this.running.keys()];
    for (const id of ids) {
      const job = this.deps.store.get(id);
      if (job) {
        this.deps.store.put({
          ...job,
          status: 'queued',
          progress: 0,
          framesRendered: 0,
          startedAt: undefined,
          error: undefined,
          message: undefined,
        });
      }
      const slot = this.running.get(id);
      if (slot) slot.cancelled = true;
      this.deps.cancelEngine(id);
    }
    if (ids.length > 0) this.deps.log?.info('Render jobs put back to waiting for the quit', { jobs: ids.length });
    await this.idle();
    return ids.length;
  }

  /** Start waiting jobs while the limit leaves room. Synchronous, so two
   *  callers at once can never both take the last free place. */
  pump(): void {
    const limits = this.deps.limits?.() ?? DEFAULT_QUEUE_LIMITS;
    while (!this.stopping && this.running.size < limits.heavyAtOnce) {
      const next = this.deps.store.list().find((j) => j.status === 'queued');
      if (!next) return;
      this.start(next, limits);
    }
  }

  /** Resolves when every running job has ended (tests, shutdown). */
  async idle(): Promise<void> {
    while (this.running.size > 0) {
      await Promise.all([...this.running.values()].map((s) => s.done));
    }
  }

  private start(job: RenderQueueJob, limits: QueueLimits): void {
    const started: RenderQueueJob = { ...job, status: 'rendering', startedAt: this.deps.now(), error: undefined };
    this.deps.store.put(started);
    this.live.begin(job.id);
    const slot = { cancelled: false, done: Promise.resolve() };
    this.running.set(job.id, slot);
    const total = this.deps.totalCores;
    const share = total ? coreShare(total, limits.coresFree, this.running.size) : undefined;
    this.deps.log?.info('Render job started', { jobId: job.id, coreShare: share, running: this.running.size });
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
    const job = this.deps.store.get(id);
    if (!job) return; // Cleared while it ran; nothing to record.
    // A job the user cancelled stays cancelled: the engine's own "Cancelled"
    // ending must not turn it into a failure.
    const status = job.status === 'cancelled' ? 'cancelled' : outcome.success ? 'done' : 'error';
    const totalFrames = last?.totalFrames ?? job.totalFrames;
    const finished: RenderQueueJob = {
      ...job,
      status,
      progress: status === 'done' ? 100 : (last?.percent ?? job.progress),
      framesRendered: status === 'done' ? totalFrames : (last?.framesRendered ?? job.framesRendered),
      totalFrames,
      outputPath: outcome.outputPath ?? job.outputPath,
      fileSize: outcome.fileSize,
      error: status === 'error' ? plainRenderError(outcome.error) : job.error,
      message: outcome.message,
      reportPath: outcome.reportPath,
      completedAt: job.completedAt ?? this.deps.now(),
    };
    this.deps.store.put(finished);
    // The row has the plain message; the log keeps the engine's whole text (T100).
    if (status === 'error') this.deps.log?.error('Render job failed', outcome.error, { jobId: id, shown: finished.error });
    else this.deps.log?.info('Render job ended', { jobId: id, status });
    this.deps.emit.complete({
      jobId: id,
      success: status === 'done',
      outputPath: finished.outputPath,
      fileSize: finished.fileSize,
      error: status === 'error' ? finished.error : undefined,
      message: finished.message,
      reportPath: finished.reportPath,
    });
    if (status === 'done') this.deps.onDone?.(finished);
    this.changed();
  }

  private sinkFor(jobId: string): RenderJobSink {
    return {
      progress: (percent, phase, message, framesRendered, totalFrames) => {
        const next = this.live.tick(jobId, percent, phase, message, framesRendered, totalFrames);
        this.deps.emit.progress({ jobId, ...next });
      },
      encoderResolved: (encoderName, hardwareAccelerated) => {
        const job = this.deps.store.get(jobId);
        if (job) this.deps.store.put({ ...job, encoderName, encoderHardwareAccelerated: hardwareAccelerated });
        this.changed();
      },
      thumbnailReady: (tsxFilePath, thumbnailPath) => this.deps.emit.thumbnail({ jobId, tsxFilePath, thumbnailPath }),
    };
  }

  private changed(): void {
    this.deps.emit.changed(this.list());
  }
}
