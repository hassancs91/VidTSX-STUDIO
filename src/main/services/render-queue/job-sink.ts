// Where a running render reports to: progress into the live book and out to
// the windows, the encoder it resolved onto its row, thumbnails to the windows.

import type { RenderJobSink } from './run-render-job';
import type { LiveProgressBook } from './live-progress';
import type { QueueEmitter } from './queue-emitter';
import type { JobStoreLike } from './scheduler-deps';

export interface JobSinkTargets {
  live: LiveProgressBook;
  store: Pick<JobStoreLike, 'get' | 'put'>;
  emit: QueueEmitter;
  changed(): void;
}

export function jobSink(jobId: string, t: JobSinkTargets): RenderJobSink {
  return {
    progress: (percent, phase, message, framesRendered, totalFrames) => {
      const next = t.live.tick(jobId, percent, phase, message, framesRendered, totalFrames);
      t.emit.progress({ jobId, ...next });
    },
    encoderResolved: (encoderName, hardwareAccelerated) => {
      const job = t.store.get(jobId);
      if (job) t.store.put({ ...job, encoderName, encoderHardwareAccelerated: hardwareAccelerated });
      t.changed();
    },
    thumbnailReady: (tsxFilePath, thumbnailPath) => t.emit.thumbnail({ jobId, tsxFilePath, thumbnailPath }),
  };
}
