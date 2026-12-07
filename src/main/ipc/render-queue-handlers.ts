// IPC for the main-process render queue: submit, list, cancel, retry and clear
// finished. Every handler checks its input and returns a plain message on
// failure; the detail goes to the log.

import type { IpcMainInvokeEvent } from 'electron';
import { logEngine } from '../../logging/log-engine';
import { getRenderQueue, submitRenderJob } from '../services/render-queue';
import { validateSubmit } from '../services/render-queue/validate-submit';
import type {
  RenderQueueActionResponse,
  RenderQueueJobRequest,
  RenderQueueListResponse,
  RenderQueueSubmitResponse,
} from '../../shared/ipc/types';

const log = logEngine.createLogger('RenderQueueIpc');
const ID_PATTERN = /^[A-Za-z0-9_-]{1,128}$/;

function readId(data: unknown): string | null {
  if (typeof data !== 'object' || data === null) return null;
  const id = (data as RenderQueueJobRequest).id;
  return typeof id === 'string' && ID_PATTERN.test(id) ? id : null;
}

function failure(action: string, err: unknown): RenderQueueActionResponse {
  log.error(`Render queue ${action} failed`, err);
  return { success: false, error: `Could not ${action} the render. See the log for details.` };
}

export async function handleRenderQueueSubmit(_e: IpcMainInvokeEvent, data: unknown): Promise<RenderQueueSubmitResponse> {
  try {
    const check = validateSubmit(data);
    if (!check.ok) {
      log.warn('Refused a render request', { reason: check.error });
      return { success: false, error: check.error };
    }
    const job = await submitRenderJob(check.value);
    return { success: true, job };
  } catch (err) {
    return failure('add', err);
  }
}

export async function handleRenderQueueList(): Promise<RenderQueueListResponse> {
  try {
    return { jobs: getRenderQueue().list() };
  } catch (err) {
    log.error('Render queue list failed', err);
    return { jobs: [], error: 'Could not read the render queue. See the log for details.' };
  }
}

export async function handleRenderQueueCancel(_e: IpcMainInvokeEvent, data: unknown): Promise<RenderQueueActionResponse> {
  try {
    const id = readId(data);
    if (!id) return { success: false, error: 'The job id is not valid.' };
    return getRenderQueue().cancel(id);
  } catch (err) {
    return failure('cancel', err);
  }
}

export async function handleRenderQueueRetry(_e: IpcMainInvokeEvent, data: unknown): Promise<RenderQueueActionResponse> {
  try {
    const id = readId(data);
    if (!id) return { success: false, error: 'The job id is not valid.' };
    return await getRenderQueue().retry(id);
  } catch (err) {
    return failure('retry', err);
  }
}

export async function handleRenderQueueClearFinished(): Promise<RenderQueueActionResponse> {
  try {
    getRenderQueue().clearFinished();
    return { success: true };
  } catch (err) {
    return failure('clear', err);
  }
}
