// Studio feedback IPC: thin wrappers over services/studio/project-feedback.ts.
// Input is checked there; a refusal reaches the user as a plain sentence and
// anything unexpected is logged in full and shown as a general message.

import type { IpcMainInvokeEvent } from 'electron';
import type {
  StudioFeedbackCaptureRequest,
  StudioFeedbackDeleteRequest,
  StudioFeedbackLoadRequest,
  StudioFeedbackResponse,
  StudioFeedbackSaveRequest,
  StudioFeedbackSyncRequest,
} from '../../shared/ipc/types';
import { logEngine } from '../../logging/log-engine';
import {
  deleteFeedbackItem,
  loadFeedback,
  saveFeedbackImage,
  saveFeedbackItem,
  syncFeedbackItems,
} from '../services/studio/project-feedback';
import { FeedbackInputError, checkRect } from '../services/studio/project-feedback-validate';

const log = logEngine.createLogger('StudioFeedbackIpc');

function failure(err: unknown, fallback: string): StudioFeedbackResponse {
  if (err instanceof FeedbackInputError) return { success: false, error: err.message };
  if (err instanceof Error && /^Invalid project id/.test(err.message)) {
    return { success: false, error: 'That project could not be found.' };
  }
  log.error(fallback, err);
  return { success: false, error: fallback };
}

export async function handleStudioFeedbackLoad(
  _event: IpcMainInvokeEvent,
  data: StudioFeedbackLoadRequest,
): Promise<StudioFeedbackResponse> {
  try {
    return { success: true, doc: await loadFeedback(data?.projectId, data?.format) };
  } catch (err) {
    return failure(err, 'The feedback could not be read.');
  }
}

export async function handleStudioFeedbackSave(
  _event: IpcMainInvokeEvent,
  data: StudioFeedbackSaveRequest,
): Promise<StudioFeedbackResponse> {
  try {
    const { doc, id } = await saveFeedbackItem(data?.projectId, data?.format, data?.item);
    return { success: true, doc, id };
  } catch (err) {
    return failure(err, 'The feedback could not be saved.');
  }
}

export async function handleStudioFeedbackDelete(
  _event: IpcMainInvokeEvent,
  data: StudioFeedbackDeleteRequest,
): Promise<StudioFeedbackResponse> {
  try {
    return { success: true, doc: await deleteFeedbackItem(data?.projectId, data?.format, data?.id) };
  } catch (err) {
    return failure(err, 'The feedback item could not be deleted.');
  }
}

export async function handleStudioFeedbackCapture(
  event: IpcMainInvokeEvent,
  data: StudioFeedbackCaptureRequest,
): Promise<StudioFeedbackResponse> {
  try {
    const rect = checkRect(data?.rect);
    const picture = await event.sender.capturePage(rect);
    const doc = await saveFeedbackImage(data?.projectId, data?.format, data?.id, picture.toPNG());
    return { success: true, doc, id: data.id };
  } catch (err) {
    return failure(err, 'The picture of the drawing could not be saved.');
  }
}

export async function handleStudioFeedbackSync(
  _event: IpcMainInvokeEvent,
  data: StudioFeedbackSyncRequest,
): Promise<StudioFeedbackResponse> {
  try {
    return { success: true, doc: await syncFeedbackItems(data?.projectId, data?.format, data?.changes) };
  } catch (err) {
    return failure(err, 'The feedback could not be moved with the edit.');
  }
}
