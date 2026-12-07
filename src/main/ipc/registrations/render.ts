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
} from '../render-queue-handlers';

export function registerRenderIpc(): void {
  ipcMain.handle(IPC.RENDER_QUEUE_SUBMIT, handleRenderQueueSubmit);
  ipcMain.handle(IPC.RENDER_QUEUE_LIST, handleRenderQueueList);
  ipcMain.handle(IPC.RENDER_QUEUE_CANCEL, handleRenderQueueCancel);
  ipcMain.handle(IPC.RENDER_QUEUE_RETRY, handleRenderQueueRetry);
  ipcMain.handle(IPC.RENDER_QUEUE_CLEAR_FINISHED, handleRenderQueueClearFinished);
  ipcMain.handle(IPC.RENDER_QUEUE_GET, handleRenderQueueGet);
  ipcMain.handle(IPC.RENDER_OPEN_FILE, handleRenderOpenFile);
  ipcMain.handle(IPC.RENDER_OPEN_FOLDER, handleRenderOpenFolder);
  ipcMain.handle(IPC.RENDER_GET_VIDEOS_DIR, handleRenderGetVideosDir);
  ipcMain.handle(IPC.RENDER_HISTORY_LOAD, handleRenderHistoryLoad);
}
