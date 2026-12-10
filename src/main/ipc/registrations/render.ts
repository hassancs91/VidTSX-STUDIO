import { ipcMain } from 'electron';
import { IPC } from '@shared/ipc/channels';
import {
  handleRenderQueueGet,
  handleRenderOpenFile,
  handleRenderOpenFolder,
  handleRenderGetVideosDir,
  handleRenderHistoryLoad,
} from '../render-handlers';
import {
  handleRenderQueueSubmit,
  handleRenderQueueList,
  handleRenderQueueCancel,
  handleRenderQueueRetry,
  handleRenderQueueClearFinished,
  handleRenderQueueMove,
  handleRenderQueueSetPriority,
} from '../render-queue-handlers';
import { handleRenderQueueLimitsGet, handleRenderQueueLimitsSet } from '../render-queue-limits-handlers';
import {
  handleRenderQueuePauseJob,
  handleRenderQueueResumeJob,
  handleRenderQueueSetPaused,
  handleRenderQueueStartNow,
} from '../render-queue-control-handlers';

export function registerRenderIpc(): void {
  ipcMain.handle(IPC.RENDER_QUEUE_SUBMIT, handleRenderQueueSubmit);
  ipcMain.handle(IPC.RENDER_QUEUE_LIST, handleRenderQueueList);
  ipcMain.handle(IPC.RENDER_QUEUE_CANCEL, handleRenderQueueCancel);
  ipcMain.handle(IPC.RENDER_QUEUE_RETRY, handleRenderQueueRetry);
  ipcMain.handle(IPC.RENDER_QUEUE_CLEAR_FINISHED, handleRenderQueueClearFinished);
  ipcMain.handle(IPC.RENDER_QUEUE_MOVE, handleRenderQueueMove);
  ipcMain.handle(IPC.RENDER_QUEUE_SET_PRIORITY, handleRenderQueueSetPriority);
  ipcMain.handle(IPC.RENDER_QUEUE_SET_PAUSED, handleRenderQueueSetPaused);
  ipcMain.handle(IPC.RENDER_QUEUE_START_NOW, handleRenderQueueStartNow);
  ipcMain.handle(IPC.RENDER_QUEUE_PAUSE_JOB, handleRenderQueuePauseJob);
  ipcMain.handle(IPC.RENDER_QUEUE_RESUME_JOB, handleRenderQueueResumeJob);
  ipcMain.handle(IPC.RENDER_QUEUE_LIMITS_GET, handleRenderQueueLimitsGet);
  ipcMain.handle(IPC.RENDER_QUEUE_LIMITS_SET, handleRenderQueueLimitsSet);
  ipcMain.handle(IPC.RENDER_QUEUE_GET, handleRenderQueueGet);
  ipcMain.handle(IPC.RENDER_OPEN_FILE, handleRenderOpenFile);
  ipcMain.handle(IPC.RENDER_OPEN_FOLDER, handleRenderOpenFolder);
  ipcMain.handle(IPC.RENDER_GET_VIDEOS_DIR, handleRenderGetVideosDir);
  ipcMain.handle(IPC.RENDER_HISTORY_LOAD, handleRenderHistoryLoad);
}
