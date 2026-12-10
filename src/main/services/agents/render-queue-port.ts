// The agents' door into the app's one render queue (release-1.6 PLAN step 1).
//
// An agent render is submitted by MAIN, under the id its `job` artifact
// carries, and followed by main; no window takes part. The port is an
// interface so the follower and the service can be tested without Electron;
// the real one loads the queue lazily, because the queue pulls in windows and
// the database.

import type { AgentJobRequest } from '../../../shared/types/agents';
import type { RenderQueueJob, RenderQueueSubmitRequest } from '../../../shared/ipc/types';

export interface RenderQueuePort {
  /** Store the request as a job. A known id returns the existing job. */
  submit(req: RenderQueueSubmitRequest): Promise<RenderQueueJob>;
  list(): Promise<RenderQueueJob[]>;
  /** Hear every change of the job list; returns the unsubscribe call. */
  subscribe(onChanged: (jobs: RenderQueueJob[]) => void): Promise<() => void>;
}

/**
 * A completed agent request (see `buildQueueRequest`) as a queue submit.
 * Null when it still lacks what the queue needs, so nothing half-built is queued.
 */
export function toQueueSubmit(request: AgentJobRequest): RenderQueueSubmitRequest | null {
  if (request.job !== 'render' || !request.tsxPath || !request.config || !request.outputPath) return null;
  return {
    id: request.jobId,
    filePath: request.tsxPath,
    fileName: `${request.outputName ?? request.config.id}.tsx`,
    compositionId: request.config.id,
    codec: 'h264',
    width: request.config.width,
    height: request.config.height,
    fps: request.config.fps,
    outputPath: request.outputPath,
    source: 'agent',
  };
}

/** The real queue, checked by the same rules a window's submit goes through. */
export const appRenderQueuePort: RenderQueuePort = {
  async submit(req) {
    const { validateSubmit } = await import('../render-queue/validate-submit');
    const check = validateSubmit(req);
    if (!check.ok) throw new Error(check.error);
    const { submitRenderJob } = await import('../render-queue');
    return submitRenderJob(check.value);
  },
  async list() {
    const { getRenderQueue } = await import('../render-queue');
    return getRenderQueue().list();
  },
  async subscribe(onChanged) {
    const { subscribeRenderQueue } = await import('../render-queue');
    return subscribeRenderQueue({ changed: onChanged });
  },
};
