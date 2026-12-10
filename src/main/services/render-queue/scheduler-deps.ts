// What the render queue's scheduler needs from the outside world: its job
// store, the windows, the engine, settings and the clock. Tests pass fakes.

import type { RenderQueueJob } from '../../../shared/ipc/types';
import type { RenderJobOutcome, RenderJobSink } from './run-render-job';
import type { QueueEmitter } from './queue-emitter';
import type { QueueLimits } from './queue-limits';
import type { PositionedJob, PositionSwap } from './job-order';
import type { FreeSpaceReader } from './disk-guard';

export interface QueueActionResult {
  success: boolean;
  error?: string;
}

export interface JobStoreLike {
  list(): PositionedJob[];
  get(id: string): RenderQueueJob | null;
  put(job: RenderQueueJob): void;
  clearFinished(): number;
  /** One page in screen order. */
  page(offset: number, limit: number): RenderQueueJob[];
  count(): number;
  /** Two jobs swap places, both or neither. */
  swapPositions(swap: PositionSwap): void;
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
  /** A retried job must wait for the user's yes again (T138: a command not
   *  approved); without it a retried job never waits for an answer. */
  retryNeedsApproval?(job: RenderQueueJob): Promise<boolean>;
  /** Told once per job that finished successfully (render history). */
  onDone?(job: RenderQueueJob): void;
  now(): number;
  /** Free space on an output drive (T16); without it no disk floor applies. */
  freeSpace?: FreeSpaceReader;
  /** Where the queue's paused state survives a restart (T18); without it the queue starts unpaused. */
  pauseStore?: { read(): boolean; save(paused: boolean): void };
  /** Suspend / resume a running job's processes (T20); without them a
   *  running render cannot be paused. */
  pauseEngine?(id: string): Promise<void>;
  resumeEngine?(id: string): Promise<void>;
  /** Run fn after ms (default: an unref'd setTimeout). Rechecks held jobs. */
  later?(fn: () => void, ms: number): void;
  log?: { info(msg: string, meta?: Record<string, unknown>): void; error(msg: string, error?: unknown, meta?: Record<string, unknown>): void };
}

/** What the scheduler gives a starting render. */
export interface RunSlot {
  /** The most cores this render may use (its share of the cores left free). */
  coreShare?: number;
}
