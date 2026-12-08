// Test helper: an in-memory DoorQueue that builds jobs the way the real one
// does (random UUIDs, the default folder) and records what it was given.

import { randomUUID } from 'crypto';
import path from 'path';
import type { RenderQueueJob } from '../../../shared/ipc/types';
import type { DoorQueue } from './door-queue';

export function fakeDoorQueue() {
  const jobs: RenderQueueJob[] = [];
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
    get: (id) => jobs.find((j) => j.id === id) ?? null,
    page: (offset, limit) => ({ jobs: jobs.slice(offset, offset + limit), total: jobs.length, paused: false }),
    waitingPlace: (id) => {
      const waiting = jobs.filter((j) => j.status === 'queued');
      const i = waiting.findIndex((j) => j.id === id);
      return i < 0 ? null : i + 1;
    },
  };
  return { queue, jobs };
}
