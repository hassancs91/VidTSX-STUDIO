// IPC for controlling the render queue from the app's own screens: pause and
// resume the queue (T18), Start now (T19), pause / resume one running render (T20). These are Electron IPC only, never
// reachable from outside the app. Input is checked here; a failure returns a plain message and
// the detail goes to the log.

import type { IpcMainInvokeEvent } from 'electron';
import { logEngine } from '../../logging/log-engine';
import { getRenderQueue } from '../services/render-queue';
import { checkJobRequest } from '../services/render-queue/validate-queue-request';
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

/** Start now (T19, D6): the person at the app forces a waiting job. */
export async function handleRenderQueueStartNow(_e: IpcMainInvokeEvent, data: unknown): Promise<RenderQueueActionResponse> {
  try {
    const check = checkJobRequest(data);
    if (!check.ok) return { success: false, error: check.error };
    return getRenderQueue().startNow(check.value.id);
  } catch (err) {
    log.error('Render queue start now failed', err);
    return { success: false, error: 'Could not start the render now. See the log for details.' };
  }
}

/** Pause one running render (T20): its processes are suspended. */
export async function handleRenderQueuePauseJob(_e: IpcMainInvokeEvent, data: unknown): Promise<RenderQueueActionResponse> {
  try {
    const check = checkJobRequest(data);
    if (!check.ok) return { success: false, error: check.error };
    return await getRenderQueue().pauseJob(check.value.id);
  } catch (err) {
    log.error('Render job pause failed', err);
    return { success: false, error: 'Could not pause the render. See the log for details.' };
  }
}

/** Resume a paused render from where it stopped (T20). */
export async function handleRenderQueueResumeJob(_e: IpcMainInvokeEvent, data: unknown): Promise<RenderQueueActionResponse> {
  try {
    const check = checkJobRequest(data);
    if (!check.ok) return { success: false, error: check.error };
    return await getRenderQueue().resumeJob(check.value.id);
  } catch (err) {
    log.error('Render job resume failed', err);
    return { success: false, error: 'Could not resume the render. See the log for details.' };
  }
}
