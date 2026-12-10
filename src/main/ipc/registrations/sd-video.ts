import { ipcMain } from 'electron';
import { IPC } from '@shared/ipc/channels';
import { handleSdVideoDownloadCompanions, handleSdVideoModelDownload } from '../sdvideo-handlers';

export function registerSdVideoIpc(): void {
  ipcMain.handle(IPC.SDVIDEO_MODEL_DOWNLOAD, handleSdVideoModelDownload);
  ipcMain.handle(IPC.SDVIDEO_DOWNLOAD_COMPANIONS, handleSdVideoDownloadCompanions);
}
