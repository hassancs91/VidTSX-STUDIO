import { ipcRenderer } from 'electron';
import { IPC } from '../../shared/ipc/channels';
import type {
  StudioFeedbackCaptureRequest,
  StudioFeedbackDeleteRequest,
  StudioFeedbackLoadRequest,
  StudioFeedbackResponse,
  StudioFeedbackSaveRequest,
  StudioFeedbackSyncRequest,
} from '../../shared/ipc/types';

export const studioFeedbackApi = {
  // ─── Studio — feedback on the live preview (feedback/feedback.json) ───
  studioFeedbackLoad: (data: StudioFeedbackLoadRequest): Promise<StudioFeedbackResponse> =>
    ipcRenderer.invoke(IPC.STUDIO_FEEDBACK_LOAD, data),
  studioFeedbackSave: (data: StudioFeedbackSaveRequest): Promise<StudioFeedbackResponse> =>
    ipcRenderer.invoke(IPC.STUDIO_FEEDBACK_SAVE, data),
  studioFeedbackDelete: (data: StudioFeedbackDeleteRequest): Promise<StudioFeedbackResponse> =>
    ipcRenderer.invoke(IPC.STUDIO_FEEDBACK_DELETE, data),
  studioFeedbackCapture: (data: StudioFeedbackCaptureRequest): Promise<StudioFeedbackResponse> =>
    ipcRenderer.invoke(IPC.STUDIO_FEEDBACK_CAPTURE, data),
  studioFeedbackSync: (data: StudioFeedbackSyncRequest): Promise<StudioFeedbackResponse> =>
    ipcRenderer.invoke(IPC.STUDIO_FEEDBACK_SYNC, data),
};
