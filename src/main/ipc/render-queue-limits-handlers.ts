// IPC for Settings › Render queue (T14): read the limits, and change them.
// The values are checked in the main process; a refused change keeps the old
// value and gets a plain message.

import type { IpcMainInvokeEvent } from 'electron';
import { logEngine } from '../../logging/log-engine';
import { failWith } from '../../shared/errors';
import { getRenderQueueLimits, setRenderQueueLimits } from '../services/render-queue';
import type { RenderQueueLimitsResponse } from '../../shared/ipc/types';

const log = logEngine.createLogger('RenderQueueIpc');

export async function handleRenderQueueLimitsGet(): Promise<RenderQueueLimitsResponse> {
  try {
    return { success: true, limits: getRenderQueueLimits() };
  } catch (err) {
    return { success: false, error: failWith(log, err, 'Could not read the render queue settings. Try again.') };
  }
}

export async function handleRenderQueueLimitsSet(_e: IpcMainInvokeEvent, data: unknown): Promise<RenderQueueLimitsResponse> {
  try {
    return setRenderQueueLimits(data);
  } catch (err) {
    return { success: false, error: failWith(log, err, 'Could not save the render queue settings. Try again.') };
  }
}
