// Where the scheduler's events go: every open window, not only the one that
// asked (release-1.6 PLAN step 1). In-process listeners (agent renders, later
// the tray and the door) subscribe here too.

import { BrowserWindow } from 'electron';
import { IPC } from '../../../shared/ipc/channels';
import type {
  RenderCompleteEvent,
  RenderProgressEvent,
  RenderQueueJob,
  ThumbnailReadyEvent,
} from '../../../shared/ipc/types';
import { logEngine } from '../../../logging/log-engine';

const log = logEngine.createLogger('RenderQueueEvents');

export interface QueueEmitter {
  /** The queue changed; `state.paused` is the queue's paused flag (T18). */
  changed(jobs: RenderQueueJob[], state?: QueueState): void;
  progress(event: RenderProgressEvent): void;
  complete(event: RenderCompleteEvent): void;
  thumbnail(event: ThumbnailReadyEvent): void;
}

export interface QueueState {
  paused: boolean;
}

export type QueueListener = Partial<QueueEmitter>;

function broadcast(channel: string, payload: unknown): void {
  for (const win of BrowserWindow.getAllWindows()) {
    if (!win.isDestroyed() && !win.webContents.isDestroyed()) win.webContents.send(channel, payload);
  }
}

/** Sends every event to all windows and to the in-process listeners. */
export function createWindowEmitter(): QueueEmitter & { subscribe(listener: QueueListener): () => void } {
  const listeners = new Set<QueueListener>();
  const each = (event: keyof QueueEmitter, fn: (l: QueueListener) => void) => {
    for (const l of listeners) {
      try {
        fn(l);
      } catch (err) {
        // One broken listener must not stop the queue or the other listeners,
        // but it is never silent (T101).
        log.error('A render queue listener failed', err, { event });
      }
    }
  };
  return {
    changed(jobs, state) {
      // Windows get a signal, not the rows: each reads the pages it shows (T17).
      broadcast(IPC.RENDER_QUEUE_CHANGED, { total: jobs.length, paused: state?.paused ?? false });
      each('changed', (l) => l.changed?.(jobs, state));
    },
    progress(event) {
      broadcast(IPC.RENDER_PROGRESS, event);
      each('progress', (l) => l.progress?.(event));
    },
    complete(event) {
      broadcast(IPC.RENDER_COMPLETE, event);
      each('complete', (l) => l.complete?.(event));
    },
    thumbnail(event) {
      broadcast(IPC.THUMBNAIL_READY, event);
      each('thumbnail', (l) => l.thumbnail?.(event));
    },
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  };
}
