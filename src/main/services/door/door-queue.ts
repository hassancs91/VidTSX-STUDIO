// The render queue as the door sees it (T29-T33): one small interface, so the
// door's calls are tested against a fake queue.

import type { RenderProgressEvent, RenderQueueJob, RenderQueueSubmitRequest } from '../../../shared/ipc/types';

/** What a door call hears from the queue (T31): any change, and live progress. */
export interface DoorQueueListener {
  changed?(): void;
  progress?(event: RenderProgressEvent): void;
}

export interface DoorQueue {
  submit(req: RenderQueueSubmitRequest, extras: { callerName: string; defaultFolder: string }): Promise<RenderQueueJob>;
  /** Queue a job already built and checked (an own-command job, T36). */
  submitJob(job: RenderQueueJob): RenderQueueJob;
  get(id: string): RenderQueueJob | null;
  page(offset: number, limit: number): { jobs: RenderQueueJob[]; total: number; paused: boolean };
  waitingPlace(id: string): number | null;
  /** Outside jobs waiting to start (the cap, T32). */
  waitingOutside(): number;
  /** Output paths of jobs waiting or rendering (T124: never written over). */
  outputsInUse(): string[];
  cancel(id: string): { success: boolean; error?: string };
  /** Hear queue events; the returned function stops listening. */
  subscribe(listener: DoorQueueListener): () => void;
}

/** The real queue (loaded on first use, never at import). */
export async function realDoorQueue(): Promise<DoorQueue> {
  const q = await import('../render-queue');
  return {
    submit: (req, extras) => q.submitRenderJob(req, extras),
    submitJob: (job) => q.getRenderQueue().submit(job),
    get: (id) => q.getRenderQueue().get(id),
    page: (offset, limit) => q.getRenderQueue().page(offset, limit),
    waitingPlace: (id) => q.waitingPlace(id),
    waitingOutside: () => q.getRenderQueue().list().filter((job) => job.status === 'queued' && job.source === 'outside').length,
    outputsInUse: () => q.getRenderQueue().list().filter((job) => job.status === 'queued' || job.status === 'rendering').map((job) => job.outputPath),
    cancel: (id) => q.getRenderQueue().cancel(id),
    subscribe: (listener) =>
      q.subscribeRenderQueue({
        changed: () => listener.changed?.(),
        progress: (event) => listener.progress?.(event),
        complete: () => listener.changed?.(),
      }),
  };
}
