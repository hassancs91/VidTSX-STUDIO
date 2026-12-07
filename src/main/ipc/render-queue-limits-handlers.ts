// IPC for Settings › Render queue (T14): read the limits, and change them.
// The values are checked in the main process; a refused change keeps the old
// value and gets a plain message.

import type { IpcMainInvokeEvent } from 'electron';
import { logEngine } from '../../logging/log-engine';
import { getRenderQueueLimits, setRenderQueueLimits } from '../services/render-queue';
import type { RenderQueueLimitsResponse } from '../../shared/ipc/types';

const log = logEngine.createLogger('RenderQueueIpc');

export async function handleRenderQueueLimitsGet(): Promise<RenderQueueLimitsResponse> {
  try {
    return { success: true, limits: getRenderQueueLimits() };
  } catch (err) {
    log.error('Reading the render queue limits failed', err);
    return { success: false, error: 'Could not read the render queue settings. See the log for details.' };
  }
}

export async function handleRenderQueueLimitsSet(_e: IpcMainInvokeEvent, data: unknown): Promise<RenderQueueLimitsResponse> {
  try {
    return setRenderQueueLimits(data);
  } catch (err) {
    log.error('Saving the render queue limits failed', err);
    return { success: false, error: 'Could not save the render queue settings. See the log for details.' };
  }
}
