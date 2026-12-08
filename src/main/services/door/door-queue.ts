// The render queue as the door sees it (T29-T33): one small interface, so the
// door's calls are tested against a fake queue.

import type { RenderQueueJob, RenderQueueSubmitRequest } from '../../../shared/ipc/types';

export interface DoorQueue {
  submit(req: RenderQueueSubmitRequest, extras: { callerName: string; defaultFolder: string }): Promise<RenderQueueJob>;
  get(id: string): RenderQueueJob | null;
  page(offset: number, limit: number): { jobs: RenderQueueJob[]; total: number; paused: boolean };
  waitingPlace(id: string): number | null;
}

/** The real queue (loaded on first use, never at import). */
export async function realDoorQueue(): Promise<DoorQueue> {
  const q = await import('../render-queue');
  return {
    submit: (req, extras) => q.submitRenderJob(req, extras),
    get: (id) => q.getRenderQueue().get(id),
    page: (offset, limit) => q.getRenderQueue().page(offset, limit),
    waitingPlace: (id) => q.waitingPlace(id),
  };
}
