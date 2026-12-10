// The app's one render queue, wired to the real engine, database and windows.
// IPC handlers, agent renders and (later) the tray and the door all go
// through here.

import { getDb, appendHistoryEntry } from '../render-queue-db';
import { cancelRender } from '../remotion-renderer';
import { cancelStudioExport } from '../studio/export-engines';
import { getOutputFolder } from '../settings';
import type { RenderQueueJob, RenderQueueSubmitRequest } from '../../../shared/ipc/types';
import { logEngine } from '../../../logging/log-engine';
import { RenderJobStore } from './job-store';
import { RenderQueueScheduler } from './scheduler';
import { createWindowEmitter, type QueueListener } from './queue-emitter';
import { runRenderJob } from './run-render-job';
import { buildJob, defaultJobOutputPath } from './build-job';
import { cancelStill } from './run-still';
import { recoverAfterRestart } from './recover';
import { uniqueOutputPath } from './unique-output-path';
import { readQueueLimits, saveQueueLimits, totalCores } from './queue-settings';
import { createPriorityLowering } from './lower-priority';
import type { QueueLimits } from './queue-limits';
import { readFreeSpace } from './free-space';
import { queuePauseStore } from './queue-pause-store';
import { runInJob, setJobHeld, trackJobSpawns } from './job-context';
import { createJobPauser } from './job-pauser';
import { createProcessSuspender } from './process-suspend';
import { cancelAttached, runAttachedJob, type AttachedSlot, type AttachedSpec } from './attached-jobs';
import { runInQueue, type RunInQueueOptions } from './queued-work';
import { cappedConcurrency } from './core-share';
import { compareStartOrder, type PositionedJob } from './job-order';
import { withClearedRows, type ClearedListener } from './cleared-rows';
import { cancelCommand, commandGate, runOwnCommandJob } from '../own-command';

const log = logEngine.createLogger('RenderQueue');
const emitter = createWindowEmitter();
let scheduler: RenderQueueScheduler | null = null;
let submitting: Promise<void> = Promise.resolve();
const clearedListeners = new Set<ClearedListener>();
const renderPriority = createPriorityLowering({ rootPid: process.pid, log });
// Pause a running render (T20): each job's processes are known by the spawns
// made inside it, and only those are suspended.
const pauser = createJobPauser({ suspender: createProcessSuspender(), onHeld: setJobHeld, log });

async function runQueuedJob(job: RenderQueueJob, sink: Parameters<typeof runRenderJob>[2], isCancelled: () => boolean, coreShare?: number) {
  try {
    // A feature's own work (a flow's render, builder stills) runs its body (T22/T23).
    if (job.attached) {
      const concurrency = coreShare === undefined ? undefined : cappedConcurrency(undefined, coreShare, totalCores());
      return await runInJob(job.id, () => runAttachedJob(job, sink, typeof concurrency === 'number' ? concurrency : undefined));
    }
    // A project's own command (T36): its whole tree is capped to the share.
    if (job.kind === 'command') return await runInJob(job.id, () => runOwnCommandJob(job, sink, isCancelled, coreShare));
    return await runInJob(job.id, () => runRenderJob(job.id, job, sink, isCancelled, coreShare));
  } finally {
    pauser.forget(job.id);
  }
}

function recordHistory(job: RenderQueueJob): void {
  if (!job.filePath || !job.outputPath || job.attached) return;
  try {
    appendHistoryEntry({
      filePath: job.filePath,
      outputPath: job.outputPath,
      completedAt: job.completedAt ?? Date.now(),
      fileName: job.fileName,
      codec: job.codec,
      width: job.width,
      height: job.height,
      scale: job.scale,
      fileSize: job.fileSize,
    });
  } catch (err) {
    log.warn('Could not add a finished render to the history', { jobId: job.id, error: err instanceof Error ? err.message : String(err) });
  }
}

/** Output paths the queue's jobs hold (scheduler created by getRenderQueue). */
function takenOutputPaths(): string[] {
  return scheduler ? scheduler.list().map((j) => j.outputPath) : [];
}

export function getRenderQueue(): RenderQueueScheduler {
  if (scheduler) return scheduler;
  // Recovery runs once, before this process can start any job: run later, it
  // would mistake a render this run already started for one a dead app left.
  const store = withClearedRows(new RenderJobStore(getDb()), () => clearedListeners, (err) =>
    log.error('A cleared-rows listener failed', err),
  );
  const outcome = recoverAfterRestart(store.list(), Date.now());
  for (const job of outcome.changed) store.put(job);
  if (outcome.changed.length > 0) log.info('Render queue recovered after a restart', { jobs: outcome.changed.length });
  trackJobSpawns(
    (jobId, pid) => pauser.noteSpawn(jobId, pid),
    (jobId, pid) => pauser.noteExit(jobId, pid),
  );
  scheduler = new RenderQueueScheduler({
    store,
    emit: emitter,
    run: (job, sink, isCancelled, slot) => runQueuedJob(job, sink, isCancelled, slot.coreShare),
    pauseEngine: (id) => pauser.pause(id),
    resumeEngine: (id) => pauser.resume(id),
    limits: readQueueLimits,
    totalCores: totalCores(),
    onRunningCount: (count) => renderPriority.setActive(count > 0),
    // A Studio export owns its own signal (engine + audio pass + mux).
    cancelEngine: (id) => cancelCommand(id) || cancelAttached(id) || cancelStudioExport(id) || cancelStill(id) || cancelRender(id),
    // A command writes where it always writes; it gets no new name (T36).
    freshOutputPath: async (job) =>
      job.command ? (job.command.output ?? job.command.folder) : uniqueOutputPath(
        defaultJobOutputPath(job, await getOutputFolder()),
        takenOutputPaths(),
      ),
    // A command not approved (any more) waits for the user's yes again (T138).
    retryNeedsApproval: async (job) => {
      if (!job.command) return false;
      const gate = await commandGate(job.command);
      return gate.ok && !gate.approved;
    },
    onDone: recordHistory,
    freeSpace: readFreeSpace,
    pauseStore: queuePauseStore,
    now: () => Date.now(),
    log,
  });
  return scheduler;
}

/** Hear every queue event inside main (agent renders, tray, door). */
export function subscribeRenderQueue(listener: QueueListener): () => void {
  return emitter.subscribe(listener);
}

/** Hear which rows "Clear finished" removed (the door's stored sources, T30). */
export function onRowsCleared(listener: ClearedListener): () => void {
  clearedListeners.add(listener);
  return () => clearedListeners.delete(listener);
}

/** Run a feature's own render work as a queue job and wait for it (T22/T23):
 *  it shows on the Queue screen, obeys the limits and can be cancelled there. */
export function runQueuedWork<T>(spec: AttachedSpec, body: (slot: AttachedSlot) => Promise<T>, opts: RunInQueueOptions): Promise<T> {
  const queue = getRenderQueue();
  // A caller's own id names the job only while no row has it.
  const fresh = spec.id && queue.get(spec.id) ? { ...spec, id: undefined } : spec;
  return runInQueue(
    {
      submit: (job) => {
        queue.submit(job);
      },
      cancel: (id) => {
        queue.cancel(id);
      },
      get: (id) => queue.get(id),
      subscribe: (onChanged) => emitter.subscribe({ changed: () => onChanged() }),
    },
    fresh,
    body,
    opts,
  );
}

/** Main-only extras for a submit: the door's caller name and its own default
 *  folder (T29). */
export interface SubmitExtras {
  callerName?: string;
  /** Where a job without an output path writes (default: the output folder). */
  defaultFolder?: string;
}

/** Store a checked request as a new job. A known id returns the existing job
 *  instead, so a repeated submit never renders twice. */
export async function submitRenderJob(req: RenderQueueSubmitRequest, extras: SubmitExtras = {}): Promise<RenderQueueJob> {
  const queue = getRenderQueue();
  if (req.id) {
    const existing = queue.list().find((j) => j.id === req.id);
    if (existing) return existing;
  }
  // One submit at a time, so two at once never pick the same free name.
  const previous = submitting;
  let release = (): void => {};
  submitting = new Promise<void>((resolve) => {
    release = resolve;
  });
  try {
    await previous;
    const job = buildJob(req, extras.defaultFolder ?? (await getOutputFolder()), Date.now());
    if (extras.callerName) job.callerName = extras.callerName;
    // A default name steps around a job or a file that already has it (T96).
    if (!req.outputPath) job.outputPath = await uniqueOutputPath(job.outputPath, takenOutputPaths());
    return queue.submit(job);
  } finally {
    release();
  }
}

/** Normal quit: put a running render back to waiting without counting a
 *  close (T98). Does nothing when the queue was never opened this run. */
export async function stopRenderQueueForQuit(): Promise<void> {
  if (!scheduler) return;
  await scheduler.stopForQuit();
}

/** Renders running right now, for the quit question and the update gate (T26).
 *  0 when the queue was never opened this run; never opens it. */
export function peekRunningJobs(): number {
  if (!scheduler) return 0;
  return scheduler.list().filter((job) => job.status === 'rendering').length;
}

/** Renders running right now, split into queue renders (they run again
 *  after a restart) and attached ones a feature started (they do not), for the
 *  quit question's words (T117). Never opens the queue. */
export function peekRunningWork(): { queue: number; attached: number } {
  if (!scheduler) return { queue: 0, attached: 0 };
  const running = scheduler.list().filter((job) => job.status === 'rendering');
  const attached = running.filter((job) => job.attached === true).length;
  return { queue: running.length - attached, attached };
}

/** At launch: put back what a dead app left half-done (on first use of the
 *  queue), then start waiting jobs. */
export function startRenderQueue(): void {
  getRenderQueue().pump();
}

/** Settings › Render queue, with the PC's core count for the screen. */
export function getRenderQueueLimits(): QueueLimits & { totalCores: number } {
  return { ...readQueueLimits(), totalCores: totalCores() };
}

/** Save new limits (refused in plain words when not allowed). A raised
 *  limit starts waiting jobs at once; a lowered one never stops a render. */
export function setRenderQueueLimits(change: unknown): { success: boolean; error?: string; limits?: QueueLimits & { totalCores: number } } {
  const saved = saveQueueLimits(change);
  if (!saved.ok) {
    log.info('Render queue limits refused', { reason: saved.error });
    return { success: false, error: saved.error };
  }
  log.info('Render queue limits changed', { ...saved.limits });
  getRenderQueue().pump();
  return { success: true, limits: getRenderQueueLimits() };
}

/** A waiting job's place in the start order (1 = next), or null when it is
 *  not waiting (the door's submit reply, T29). */
export function waitingPlace(id: string): number | null {
  const waiting = getRenderQueue()
    .list()
    .filter((job) => job.status === 'queued') as PositionedJob[];
  waiting.sort(compareStartOrder);
  const index = waiting.findIndex((job) => job.id === id);
  return index < 0 ? null : index + 1;
}
