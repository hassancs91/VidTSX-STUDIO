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
  get(id: string): RenderQueueJob | null;
  page(offset: number, limit: number): { jobs: RenderQueueJob[]; total: number; paused: boolean };
  waitingPlace(id: string): number | null;
  /** Hear queue events; the returned function stops listening. */
  subscribe(listener: DoorQueueListener): () => void;
}

/** The real queue (loaded on first use, never at import). */
export async function realDoorQueue(): Promise<DoorQueue> {
  const q = await import('../render-queue');
  return {
    submit: (req, extras) => q.submitRenderJob(req, extras),
    get: (id) => q.getRenderQueue().get(id),
    page: (offset, limit) => q.getRenderQueue().page(offset, limit),
    waitingPlace: (id) => q.waitingPlace(id),
    subscribe: (listener) =>
      q.subscribeRenderQueue({
        changed: () => listener.changed?.(),
        progress: (event) => listener.progress?.(event),
        complete: () => listener.changed?.(),
      }),
  };
}
