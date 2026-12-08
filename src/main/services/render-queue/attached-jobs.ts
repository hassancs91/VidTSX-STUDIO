// Work an in-app feature runs inside a queue slot (T22/T23): a flow's render,
// a media tool's render, the builder's stills. The feature keeps its own
// engine code; the queue decides when it starts (limits, pause, priority,
// Start now), shows it on the Queue screen, cancels and pauses it. The body
// lives only in memory, so after a restart (or once its caller has its
// answer) it cannot run again.

import { randomUUID } from 'crypto';
import { AsyncLocalStorage } from 'async_hooks';
import type { RenderJobKind, RenderQueueJob } from '../../../shared/ipc/types';
import type { RenderJobOutcome, RenderJobSink } from './run-render-job';
import type { RenderSource } from './render-source';

export const ATTACHED_GONE =
  'The app closed before this job finished. Start it again from where it was started (the flow, Studio or the builder).';
export const ATTACHED_NO_RETRY =
  'This job was started by a flow, Studio or the builder. Start it again from there.';

/** What the queue hands a running body. */
export interface AttachedSlot {
  /** Aborted when the job is cancelled from the Queue screen or by its caller. */
  signal: AbortSignal;
  /** The Remotion concurrency a heavy job may use (its share of the cores
   *  left free, T14); none = no cap. */
  concurrency?: number;
  progress(percent: number, message?: string, framesRendered?: number, totalFrames?: number): void;
}

export type AttachedBody = (slot: AttachedSlot) => Promise<unknown>;

/** What a feature asks the queue to run for it. */
export interface AttachedSpec {
  /** 'render' is heavy; a 'still' or 'probe' runs in the light lane. */
  kind: RenderJobKind;
  /** The row's name on the Queue screen (a file name). */
  label: string;
  /** The TSX file the work renders, when there is one. */
  filePath?: string;
  compositionId?: string;
  /** Where the result goes (a file, or the folder of a batch of stills). */
  outputPath: string;
  width?: number;
  height?: number;
  fps?: number;
  /** A caller-chosen id (the flow's job id), else a random one. */
  id?: string;
}

interface Entry {
  body: AttachedBody;
  controller: AbortController;
  result?: unknown;
  error?: unknown;
}

const entries = new Map<string, Entry>();
const slots = new AsyncLocalStorage<AttachedSlot>();

/** The slot of the attached job the running code belongs to, if any: work
 *  asked for inside it (a still inside a contact sheet) runs in that slot
 *  rather than queueing behind itself. */
export function currentAttachedSlot(): AttachedSlot | undefined {
  return slots.getStore();
}

/** The queue row for an attached job. */
export function attachedJobRecord(spec: AttachedSpec, source: RenderSource, now: number): RenderQueueJob {
  return {
    id: spec.id ?? randomUUID(),
    fileName: spec.label,
    filePath: spec.filePath ?? '',
    compositionId: spec.compositionId ?? spec.label,
    outputPath: spec.outputPath,
    codec: 'h264',
    width: spec.width ?? 1920,
    height: spec.height ?? 1080,
    fps: spec.fps ?? 30,
    source: source.source,
    ...(source.name ? { callerName: source.name } : {}),
    ...(source.ref ? { sourceRef: source.ref } : {}),
    attached: true,
    priority: 1,
    kind: spec.kind,
    restarts: 0,
    status: 'queued',
    progress: 0,
    framesRendered: 0,
    totalFrames: 0,
    createdAt: now,
  };
}

export function registerAttached(id: string, body: AttachedBody): void {
  entries.set(id, { body, controller: new AbortController() });
}

/** The body's result or thrown error once it ran; forgets the job. */
export function takeAttachedResult(id: string): { result?: unknown; error?: unknown } {
  const entry = entries.get(id);
  entries.delete(id);
  return entry ? { result: entry.result, error: entry.error } : {};
}

/** Stop a running body; false when no body is known under that id. */
export function cancelAttached(id: string): boolean {
  const entry = entries.get(id);
  if (!entry) return false;
  entry.controller.abort();
  return true;
}

/** Run an attached job's body in its queue slot. A job without a body (the
 *  app restarted) fails in plain words. */
export async function runAttachedJob(job: RenderQueueJob, sink: RenderJobSink, concurrency?: number): Promise<RenderJobOutcome> {
  const entry = entries.get(job.id);
  if (!entry) return { success: false, error: ATTACHED_GONE };
  // A body put back to waiting (a pause casualty) runs again with a fresh signal.
  if (entry.controller.signal.aborted) entry.controller = new AbortController();
  entry.error = undefined;
  try {
    const slot: AttachedSlot = {
      signal: entry.controller.signal,
      concurrency,
      progress: (percent, message, frames, total) => sink.progress(percent, 'rendering', message, frames, total),
    };
    entry.result = await slots.run(slot, () => entry.body(slot));
    return { success: true, outputPath: job.outputPath };
  } catch (err) {
    entry.error = err;
    return { success: false, error: err instanceof Error ? err.message : String(err) };
  }
}
