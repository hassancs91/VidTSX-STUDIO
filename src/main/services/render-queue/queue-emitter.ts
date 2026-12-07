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

export interface QueueEmitter {
  changed(jobs: RenderQueueJob[]): void;
  progress(event: RenderProgressEvent): void;
  complete(event: RenderCompleteEvent): void;
  thumbnail(event: ThumbnailReadyEvent): void;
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
  const each = (fn: (l: QueueListener) => void) => {
    for (const l of listeners) {
      try {
        fn(l);
      } catch {
        // One broken listener must not stop the queue or the other listeners.
      }
    }
  };
  return {
    changed(jobs) {
      broadcast(IPC.RENDER_QUEUE_CHANGED, { jobs });
      each((l) => l.changed?.(jobs));
    },
    progress(event) {
      broadcast(IPC.RENDER_PROGRESS, event);
      each((l) => l.progress?.(event));
    },
    complete(event) {
      broadcast(IPC.RENDER_COMPLETE, event);
      each((l) => l.complete?.(event));
    },
    thumbnail(event) {
      broadcast(IPC.THUMBNAIL_READY, event);
      each((l) => l.thumbnail?.(event));
    },
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  };
}
