// IPC for controlling the whole render queue from the Queue screen: pause and
// resume (T18). Input is checked here; a failure returns a plain message and
// the detail goes to the log.

import type { IpcMainInvokeEvent } from 'electron';
import { logEngine } from '../../logging/log-engine';
import { getRenderQueue } from '../services/render-queue';
import type { RenderQueueActionResponse } from '../../shared/ipc/types';

const log = logEngine.createLogger('RenderQueueIpc');

function readPaused(data: unknown): boolean | null {
  if (typeof data !== 'object' || data === null) return null;
  const paused = (data as { paused?: unknown }).paused;
  return typeof paused === 'boolean' ? paused : null;
}

export async function handleRenderQueueSetPaused(_e: IpcMainInvokeEvent, data: unknown): Promise<RenderQueueActionResponse> {
  try {
    const paused = readPaused(data);
    if (paused === null) return { success: false, error: 'Say whether the queue should be paused (true or false).' };
    return getRenderQueue().setPaused(paused);
  } catch (err) {
    log.error('Render queue pause failed', err);
    return { success: false, error: 'Could not pause or resume the queue. See the log for details.' };
  }
}
