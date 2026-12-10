import { ipcRenderer } from 'electron';
import { IPC } from '../../shared/ipc/channels';
import type {
  RenderCompleteEvent,
  RenderGetVideosDirResponse,
  RenderHistoryLoadResponse,
  RenderOpenFileRequest,
  RenderOpenFileResponse,
  RenderOpenFolderRequest,
  RenderOpenFolderResponse,
  RenderProgressEvent,
  RenderQueueGetResponse,
  RenderQueueActionResponse,
  RenderQueueChangedEvent,
  RenderQueueJobRequest,
  RenderQueueLimitsResponse,
  RenderQueueLimitsSetRequest,
  RenderQueueListRequest,
  RenderQueuePausedRequest,
  RenderQueueListResponse,
  RenderQueueMoveRequest,
  RenderQueuePriorityRequest,
  RenderQueueSubmitRequest,
  RenderQueueSubmitResponse,
} from '../../shared/ipc/types';

export const renderApi = {
  // ─── Render operations ───
  // Render operations
  renderQueueGet: (): Promise<RenderQueueGetResponse> =>
    ipcRenderer.invoke(IPC.RENDER_QUEUE_GET, {}),
  renderOpenFile: (data: RenderOpenFileRequest): Promise<RenderOpenFileResponse> =>
    ipcRenderer.invoke(IPC.RENDER_OPEN_FILE, data),
  renderOpenFolder: (data: RenderOpenFolderRequest): Promise<RenderOpenFolderResponse> =>
    ipcRenderer.invoke(IPC.RENDER_OPEN_FOLDER, data),
  renderGetVideosDir: (): Promise<RenderGetVideosDirResponse> =>
    ipcRenderer.invoke(IPC.RENDER_GET_VIDEOS_DIR),
  renderHistoryLoad: (): Promise<RenderHistoryLoadResponse> =>
    ipcRenderer.invoke(IPC.RENDER_HISTORY_LOAD),

  // ─── The main-process queue ───
  renderQueueSubmit: (data: RenderQueueSubmitRequest): Promise<RenderQueueSubmitResponse> =>
    ipcRenderer.invoke(IPC.RENDER_QUEUE_SUBMIT, data),
  renderQueueList: (data?: RenderQueueListRequest): Promise<RenderQueueListResponse> =>
    ipcRenderer.invoke(IPC.RENDER_QUEUE_LIST, data),
  renderQueueMove: (data: RenderQueueMoveRequest): Promise<RenderQueueActionResponse> =>
    ipcRenderer.invoke(IPC.RENDER_QUEUE_MOVE, data),
  renderQueueSetPriority: (data: RenderQueuePriorityRequest): Promise<RenderQueueActionResponse> =>
    ipcRenderer.invoke(IPC.RENDER_QUEUE_SET_PRIORITY, data),
  renderQueueSetPaused: (data: RenderQueuePausedRequest): Promise<RenderQueueActionResponse> =>
    ipcRenderer.invoke(IPC.RENDER_QUEUE_SET_PAUSED, data),
  renderQueueStartNow: (data: RenderQueueJobRequest): Promise<RenderQueueActionResponse> =>
    ipcRenderer.invoke(IPC.RENDER_QUEUE_START_NOW, data),
  renderQueuePauseJob: (data: RenderQueueJobRequest): Promise<RenderQueueActionResponse> =>
    ipcRenderer.invoke(IPC.RENDER_QUEUE_PAUSE_JOB, data),
  renderQueueResumeJob: (data: RenderQueueJobRequest): Promise<RenderQueueActionResponse> =>
    ipcRenderer.invoke(IPC.RENDER_QUEUE_RESUME_JOB, data),
  renderQueueCancel: (data: RenderQueueJobRequest): Promise<RenderQueueActionResponse> =>
    ipcRenderer.invoke(IPC.RENDER_QUEUE_CANCEL, data),
  renderQueueRetry: (data: RenderQueueJobRequest): Promise<RenderQueueActionResponse> =>
    ipcRenderer.invoke(IPC.RENDER_QUEUE_RETRY, data),
  renderQueueClearFinished: (): Promise<RenderQueueActionResponse> =>
    ipcRenderer.invoke(IPC.RENDER_QUEUE_CLEAR_FINISHED),
  renderQueueLimitsGet: (): Promise<RenderQueueLimitsResponse> => ipcRenderer.invoke(IPC.RENDER_QUEUE_LIMITS_GET),
  renderQueueLimitsSet: (data: RenderQueueLimitsSetRequest): Promise<RenderQueueLimitsResponse> =>
    ipcRenderer.invoke(IPC.RENDER_QUEUE_LIMITS_SET, data),
  onRenderQueueChanged: (callback: (data: RenderQueueChangedEvent) => void) => {
    const handler = (_event: Electron.IpcRendererEvent, data: RenderQueueChangedEvent) => callback(data);
    ipcRenderer.on(IPC.RENDER_QUEUE_CHANGED, handler);
    return () => ipcRenderer.removeListener(IPC.RENDER_QUEUE_CHANGED, handler);
  },

  // ─── Render event listeners ───
  // Render event listeners
  onRenderProgress: (callback: (data: RenderProgressEvent) => void) => {
    const handler = (_event: Electron.IpcRendererEvent, data: RenderProgressEvent) => callback(data);
    ipcRenderer.on(IPC.RENDER_PROGRESS, handler);
    return () => ipcRenderer.removeListener(IPC.RENDER_PROGRESS, handler);
  },
  onRenderComplete: (callback: (data: RenderCompleteEvent) => void) => {
    const handler = (_event: Electron.IpcRendererEvent, data: RenderCompleteEvent) => callback(data);
    ipcRenderer.on(IPC.RENDER_COMPLETE, handler);
    return () => ipcRenderer.removeListener(IPC.RENDER_COMPLETE, handler);
  },
};
