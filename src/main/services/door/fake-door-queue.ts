// Test helper: an in-memory DoorQueue that builds jobs the way the real one
// does (random UUIDs, the default folder) and records what it was given.

import { randomUUID } from 'crypto';
import path from 'path';
import type { RenderQueueJob } from '../../../shared/ipc/types';
import type { RenderProgressEvent } from '../../../shared/ipc/types';
import type { DoorQueue, DoorQueueListener } from './door-queue';

export function fakeDoorQueue() {
  const jobs: RenderQueueJob[] = [];
  const listeners = new Set<DoorQueueListener>();
  const queue: DoorQueue = {
    submit: async (req, extras) => {
      const job: RenderQueueJob = {
        id: randomUUID(),
        fileName: req.fileName,
        filePath: req.filePath,
        compositionId: req.compositionId,
        outputPath: req.outputPath ?? path.join(extras.defaultFolder, `${req.compositionId}.mp4`),
        codec: req.codec,
        width: req.width,
        height: req.height,
        fps: req.fps,
        inputProps: req.inputProps,
        status: 'queued',
        progress: 0,
        framesRendered: 0,
        totalFrames: 0,
        createdAt: Date.now(),
        source: req.source === 'app' ? 'tsx-creator' : req.source,
        callerName: extras.callerName,
      };
      jobs.push(job);
      return job;
    },
    submitJob: (job) => {
      jobs.push(job);
      return job;
    },
    get: (id) => jobs.find((j) => j.id === id) ?? null,
    page: (offset, limit) => ({ jobs: jobs.slice(offset, offset + limit), total: jobs.length, paused: false }),
    waitingPlace: (id) => {
      const waiting = jobs.filter((j) => j.status === 'queued');
      const i = waiting.findIndex((j) => j.id === id);
      return i < 0 ? null : i + 1;
    },
    outputsInUse: () => jobs.filter((j) => j.status === 'queued' || j.status === 'rendering').map((j) => j.outputPath),
    waitingOutside: () => jobs.filter((j) => j.status === 'queued' && j.source === 'outside').length,
    cancel: (id) => {
      const job = jobs.find((j) => j.id === id);
      if (!job || ['done', 'error', 'cancelled'].includes(job.status)) return { success: false, error: 'Not cancellable.' };
      job.status = 'cancelled';
      for (const l of [...listeners]) l.changed?.();
      return { success: true };
    },
    subscribe: (listener) => {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
  };
  /** Change a job the way the scheduler would, and tell the listeners. */
  const update = (id: string, change: Partial<RenderQueueJob>) => {
    const job = jobs.find((j) => j.id === id);
    if (job) Object.assign(job, change);
    for (const l of [...listeners]) l.changed?.();
  };
  const progress = (event: RenderProgressEvent) => {
    for (const l of [...listeners]) l.progress?.(event);
  };
  return { queue, jobs, update, progress, listenerCount: () => listeners.size };
}
